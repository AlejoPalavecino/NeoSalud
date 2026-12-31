import { timelineContext } from "./context";
import { deriveCardio, deriveElectro, deriveMetabolic, deriveNeuroImaging } from "./event-systems";
import { ALL_SECTIONS, conditionMet, type FieldValue } from "@/clinical-schema";
import { levelDays, type LevelStep } from "./care-levels";
import { stayInput, systemDiagnoses, sysDxText } from "./drafts";
import { fmtDate, fmtGa, num } from "./format";
import {
  deriveCatheters,
  deriveNutrition,
  deriveRespiratory,
  deriveRopWorst,
  stayDays,
  type Coverage,
  type RespEvent,
} from "./hospitalization";
import type { ClinicalRecord } from "./record";
import { hypertensiveDisorders, PENDING_OFFICIAL } from "./scores";
import { appliesTo } from "./unit";

// Exportación con todas las variables (PED-05, portado de maqueta/engine.js: buildExportTable,
// DERIVED_COLUMNS, deriveLevelDays, deriveAntibioticDays, exportFields, IDENTIFYING). Una fila por
// paciente con una columna por cada variable del esquema (ingreso, hospitalización y egreso) más las
// derivadas. Reglas de valores: vacío = sin responder; «NA» = no aplica (rama cerrada o fuera de
// riesgo); «SD» = sin dato en una cronología no cerrada. Nunca 0 ni «No» por defecto.

export type ExportCell = string | number;
export type ExportTable = {
  /** [clave, etiqueta] de cada columna. */
  headers: [string, string][];
  rows: ExportCell[][];
  derived: { key: string; label: string; rule: string }[];
};

export type ExportOptions = {
  /** Pseudonimizada: sin identificatorios y con las fechas a mes/año. */
  anon?: boolean;
  /** Fecha de corte (aaaa-mm-dd) para las internaciones en curso. */
  asOf: string;
  /** Código seudónimo de cada paciente (solo en la pseudonimizada). Por defecto ANON-0001… */
  pseudonym?: (rec: ClinicalRecord, index: number) => string;
};

/** Identificatorios que no salen en la exportación pseudonimizada. */
export const IDENTIFYING = [
  "hc",
  "caseNumber",
  "rnDni",
  "motherName",
  "motherDni",
  "fatherName",
  "birthTime",
  "idBand",
  // Texto libre de la hipotermia: podría identificar.
  "neuro.hypoStopReason",
  "neuro.rewarmingDetail",
];

const LEVEL_IDS = ["UCI", "UTI1", "UTI2", "CE"] as const;
const LEVEL_LABELS: Record<string, string> = {
  UCI: "UCI",
  UTI1: "UTI 1",
  UTI2: "UTI 2",
  CE: "Cuidados especiales",
};

const exportFields = () =>
  ALL_SECTIONS.flatMap((section) => section.fields.map((field) => ({ field, section })));

export type LevelDaysSummary = {
  known: boolean;
  days: Record<string, number>;
  changes: number;
  escalations: number;
};

/** Días en cada nivel según el recorrido (cada período termina donde empieza el siguiente). */
export function deriveLevelDays(rec: ClinicalRecord, asOf: string): LevelDaysSummary {
  const hist: LevelStep[] = [...(rec.levelHistory ?? [])].sort((a, b) => a.date.localeCompare(b.date));
  const days: Record<string, number> = Object.fromEntries(LEVEL_IDS.map((id) => [id, 0]));
  if (!hist.length) return { known: false, days, changes: 0, escalations: 0 };
  const worked = levelDays({ ...rec, levelHistory: hist }, asOf);
  for (const id of LEVEL_IDS) days[id] = worked[id] ?? 0;
  const rank = (id: string) => LEVEL_IDS.indexOf(id as (typeof LEVEL_IDS)[number]);
  let escalations = 0;
  hist.forEach((h, i) => {
    if (i > 0 && rank(h.level) < rank(hist[i - 1]!.level)) escalations++;
  });
  return { known: true, days, changes: hist.length - 1, escalations };
}

type Iaas = { abx1?: unknown; abx2?: unknown; days?: unknown; syndrome?: unknown };

/** Días de antibióticos: suma de los días de tratamiento de los episodios de IAAS. */
export function deriveAntibioticDays(rec: ClinicalRecord): number | "" {
  const eps = rec.timelines.iaas as unknown as readonly Iaas[];
  const closed = rec.coverage.iaas === "completa";
  if (!eps.length) return closed ? 0 : "";
  if (eps.some((e) => (e.abx1 || e.abx2) && num(e.days) === null)) return "";
  return eps.reduce((acc, e) => acc + (num(e.days) ?? 0), 0);
}

type Derived = {
  key: string;
  label: string;
  rule: string;
  /** Una función por paciente; recibe el contexto ya resuelto para no repetir cálculos. */
  value: (c: Ctx) => ExportCell | readonly string[] | null | undefined;
};

type Ctx = {
  rec: ClinicalRecord;
  asOf: string;
  levels: LevelDaysSummary;
  resp: ReturnType<typeof deriveRespiratory>;
  cath: ReturnType<typeof deriveCatheters>;
  nutr: ReturnType<typeof deriveNutrition>;
  rop: ReturnType<typeof deriveRopWorst>;
};

const iaasOf = (c: Ctx) => c.rec.timelines.iaas as unknown as readonly Iaas[];

const RESP_DAYS: [string, string, (r: Ctx["resp"]) => number][] = [
  ["vm", "ventilación mecánica (VMC + VAFO)", (r) => r.totals.vmc + r.totals.vafo],
  ["vmc", "VMC", (r) => r.totals.vmc],
  ["vafo", "VAFO", (r) => r.totals.vafo],
  ["vni", "VNI (NIPPV / BiPAP)", (r) => r.totals.vni],
  ["ino", "óxido nítrico inhalado (iNO)", (r) => r.totals.ino],
  ["cpap", "CPAP", (r) => r.totals.cpap],
  ["cnaf", "cánula de alto flujo", (r) => r.totals.cnaf],
  ["cn", "cánula nasal", (r) => r.totals.cn],
  ["o2", "oxígeno (cualquier soporte)", (r) => r.totals.o2],
];

const CATHETERS: [string, string][] = [
  ["CVU", "catéter venoso umbilical"],
  ["CAU", "catéter arterial umbilical"],
  ["PICC", "vía central percutánea (PICC)"],
  ["CVC", "otros accesos venosos centrales"],
];

/** Columnas derivadas, con la misma clave y regla que la maqueta. */
const DERIVED_COLUMNS: Derived[] = [
  {
    key: "eg_semanas_dias",
    label: "Edad gestacional (sem+días)",
    rule: "EG al nacer",
    value: ({ rec }) => fmtGa(rec.values.gaWeeks, rec.values.gaDays, ""),
  },
  {
    key: "peso_nacer_g",
    label: "Peso al nacer (g)",
    rule: "Dato de la ficha",
    value: ({ rec }) => num(rec.values.birthWeight) ?? "",
  },
  {
    // Bloqueado hasta tener las tablas oficiales: la celda dice «pendiente de datos oficiales».
    key: "fenton_clasificacion",
    label: "Fenton 2025 (PEG / AEG / GEG)",
    rule: "EG, sexo y peso al nacer",
    value: () => PENDING_OFFICIAL,
  },
  {
    key: "trastorno_hipertensivo_embarazo",
    label: "Trastornos hipertensivos del embarazo",
    rule: "SHIE o HTA crónica en patologías obstétricas",
    value: ({ rec }) => {
      const h = hypertensiveDisorders(rec);
      return h.value + (h.items.length ? ` (${h.items.join("; ")})` : "");
    },
  },
  {
    key: "nivel_actual",
    label: "Nivel de cuidados actual o al egreso",
    rule: "Último período del recorrido",
    value: ({ rec }) => rec.sectorName ?? rec.sector ?? "",
  },
  ...LEVEL_IDS.map((id): Derived => ({
    key: `dias_${id.toLowerCase()}`,
    label: `Días en ${LEVEL_LABELS[id]}`,
    rule: "Suma de los períodos del recorrido por niveles",
    value: ({ levels }) => (levels.known ? levels.days[id]! : ""),
  })),
  {
    key: "cambios_nivel",
    label: "Cambios de nivel",
    rule: "Pases registrados en el recorrido",
    value: ({ levels }) => (levels.known ? levels.changes : ""),
  },
  {
    key: "escaladas_nivel",
    label: "Escaladas de nivel",
    rule: "Pases a un nivel de mayor complejidad",
    value: ({ levels }) => (levels.known ? levels.escalations : ""),
  },
  {
    key: "aislamiento_actual",
    label: "En aislamiento",
    rule: "Indicación vigente",
    value: ({ rec }) => (rec.isolation ? (rec.isolation.active ? "Sí" : "No") : ""),
  },
  {
    key: "aislamiento_tipos",
    label: "Precauciones de aislamiento",
    rule: "Contacto, gotas, respiratorio, protector",
    value: ({ rec }) => (!rec.isolation ? "" : rec.isolation.active ? rec.isolation.types.join(" + ") : "NA"),
  },
  {
    key: "aislamiento_desde",
    label: "Aislamiento desde",
    rule: "Fecha de indicación",
    value: ({ rec }) => (!rec.isolation ? "" : rec.isolation.active ? (rec.isolation.since ?? "") : "NA"),
  },
  ...RESP_DAYS.map(([k, lab, fn]): Derived => ({
    key: `dias_${k}`,
    label: `Días de ${lab}`,
    rule: "Línea de tiempo respiratoria (cronología cerrada)",
    value: ({ resp }) => (resp.complete ? fn(resp) : resp.eventCount ? "SD" : ""),
  })),
  {
    key: "o2_dia_28",
    label: "O2 al día 28",
    rule: "Línea de tiempo respiratoria",
    value: ({ resp }) => resp.o2Day28,
  },
  {
    key: "o2_36_semanas",
    label: "O2 a las 36 sem de EG corregida",
    rule: "Línea de tiempo respiratoria",
    value: ({ resp }) => resp.o2At36w,
  },
  {
    key: "dbp",
    label: "Displasia broncopulmonar",
    rule: "Jensen 2019 (EG < 32 sem)",
    value: ({ resp }) =>
      /^Grado|Sin soporte/.test(resp.jensen) ? "Sí" : resp.jensen === "Sin DBP" ? "No" : resp.jensen,
  },
  {
    key: "dbp_jensen",
    label: "DBP · grado de Jensen",
    rule: "O2 y soporte a las 36 sem",
    value: ({ resp }) => resp.jensen,
  },
  {
    key: "dbp_bancalari",
    label: "DBP · Bancalari (NICHD 2001)",
    rule: "O2 y FiO2 a las 36 sem",
    value: ({ resp }) => resp.bancalari,
  },
  ...CATHETERS.map(([t, lab]): Derived => ({
    key: `dias_${t.toLowerCase()}`,
    label: `Días de ${lab}`,
    rule: "Colocación y retiro de cada catéter",
    value: ({ cath }) => (cath.count ? (cath.byType[t] ?? 0) : ""),
  })),
  {
    key: "dias_cateter_total",
    label: "Días-catéter totales",
    rule: "Suma de todos los catéteres",
    value: ({ cath }) => (cath.count ? cath.totalDays : ""),
  },
  {
    key: "iaas_episodios",
    label: "Episodios de IAAS",
    rule: "Línea de IAAS",
    value: (c) => {
      const e = iaasOf(c);
      return e.length ? e.length : c.rec.coverage.iaas === "completa" ? 0 : "";
    },
  },
  {
    key: "sepsis_tardia",
    label: "Sepsis tardía",
    rule: "Episodio de IAAS con cuadro «Sepsis»",
    value: (c) =>
      iaasOf(c).some((x) => x.syndrome === "Sepsis") ? "Sí" : c.rec.coverage.iaas === "completa" ? "No" : "",
  },
  {
    key: "dias_antibioticos",
    label: "Días de antibióticos",
    rule: "Suma de días de tratamiento de los episodios",
    value: ({ rec }) => deriveAntibioticDays(rec),
  },
  {
    key: "rop_peor_estadio",
    label: "ROP · peor estadio",
    rule: "Controles oftalmológicos (en riesgo: < 32 sem o ≤ 1.500 g)",
    value: ({ rop }) => (rop.inRisk === false ? "NA" : rop.worstStage || (rop.inRisk ? "SD" : "")),
  },
  {
    key: "rop_tratada",
    label: "ROP · tratada",
    rule: "Algún control con tratamiento",
    value: ({ rop }) => (rop.inRisk === false ? "NA" : rop.worstStage ? (rop.treated ? "Sí" : "No") : ""),
  },
  {
    key: "dias_npt",
    label: "Días de nutrición parenteral",
    rule: "Línea de tiempo nutricional",
    value: ({ nutr }) => (nutr.complete || nutr.nptDays ? nutr.nptDays : ""),
  },
  {
    key: "dia_inicio_enteral",
    label: "Día de inicio enteral",
    rule: "Línea de tiempo nutricional",
    value: ({ nutr }) => nutr.enteralStartDay ?? "",
  },
  {
    key: "dia_100cc_kg",
    label: "Día de 100 cc/kg/día enteral",
    rule: "Línea de tiempo nutricional",
    value: ({ nutr }) => nutr.day100cc ?? "",
  },
  {
    key: "dia_inicio_probioticos",
    label: "Día de inicio de probióticos",
    rule: "Línea de tiempo nutricional",
    value: ({ nutr }) => nutr.probioticsDay ?? "",
  },
  // MEC-B (docs/12 corte 3): cardiovascular, neuroimagen y metabólico desde sus cronologías.
  {
    key: "hipoglucemia",
    label: "Hipoglucemia (alguna vez)",
    rule: "Eventos metabólicos; sin eventos, la respuesta anterior «No» (D14)",
    value: ({ rec }) => deriveMetabolic(rec).hypoEver,
  },
  {
    key: "hipoglucemia_tratamiento_ev",
    label: "Hipoglucemia con tratamiento EV",
    rule: "Algún evento de hipoglucemia con bolo EV de dextrosa o aumento del flujo de glucosa",
    value: ({ rec }) => deriveMetabolic(rec).hypoIvTreated,
  },
  {
    key: "hiperglucemia_insulina",
    label: "Hiperglucemia con insulina",
    rule: "Algún evento de hiperglucemia que requirió insulina",
    value: ({ rec }) => deriveMetabolic(rec).hyperInsulin,
  },
  {
    key: "alteraciones_metabolicas",
    label: "Alteraciones metabólicas (recuento)",
    rule: "Eventos por alteración, «Alteración: n»",
    value: ({ rec }) =>
      Object.entries(deriveMetabolic(rec).byAlteration)
        .map(([k, n]) => `${k}: ${n}`)
        .join("; "),
  },
  {
    key: "ecocardiogramas",
    label: "Ecocardiogramas (n)",
    rule: "Eventos de la evaluación cardiovascular con ecocardiograma",
    value: ({ rec }) => {
      const c = deriveCardio(rec);
      return c.count ? c.echoCount : "";
    },
  },
  {
    key: "dap",
    label: "DAP (alguna vez)",
    rule: "Algún evento con ductus «Sí»; «No» solo si algún evento lo responde y ninguno dice «Sí»",
    value: ({ rec }) => deriveCardio(rec).dap,
  },
  {
    key: "dap_ciclos",
    label: "Ciclos de tratamiento del DAP",
    rule: "Pares droga + n.º de ciclo distintos; un tratamiento sin n.º no se cuenta",
    value: ({ rec }) => {
      const c = deriveCardio(rec);
      return c.dap === "Sí" && c.cyclesKnown ? c.cycles : "";
    },
  },
  {
    key: "dap_drogas",
    label: "Drogas usadas para el DAP",
    rule: "Drogas distintas registradas en los eventos con ductus",
    value: ({ rec }) => deriveCardio(rec).drugs.join("; "),
  },
  {
    key: "dap_cierre_invasivo",
    label: "Cierre invasivo del DAP",
    rule: "Ligadura quirúrgica o cierre percutáneo registrado en algún evento",
    value: ({ rec }) => deriveCardio(rec).invasive,
  },
  {
    key: "funcion_ventricular_alterada",
    label: "Alteración de la función ventricular",
    rule: "Algún evento con función ventricular alterada",
    value: ({ rec }) => deriveCardio(rec).ventDysf,
  },
  {
    key: "htp",
    label: "Hipertensión pulmonar (alguna vez)",
    rule: "Algún evento con HTP",
    value: ({ rec }) => deriveCardio(rec).htp,
  },
  {
    key: "dva",
    label: "Drogas vasoactivas (alguna vez)",
    rule: "Algún evento que requirió DVA (los días no se calculan, D19)",
    value: ({ rec }) => deriveCardio(rec).dva,
  },
  {
    key: "ecografias_cerebrales",
    label: "Ecografías cerebrales (n)",
    rule: "Estudios de neuroimagen de tipo ecografía",
    value: ({ rec }) => {
      const n = deriveNeuroImaging(rec);
      return n.count ? n.usCount : "";
    },
  },
  {
    key: "rmn_cerebrales",
    label: "Resonancias magnéticas (n)",
    rule: "Estudios de neuroimagen de tipo RMN",
    value: ({ rec }) => {
      const n = deriveNeuroImaging(rec);
      return n.count ? n.mriCount : "";
    },
  },
  {
    key: "tac_craneo",
    label: "Tomografías de cráneo (n)",
    rule: "Estudios de neuroimagen de tipo TAC (el hallazgo es texto libre y no se exporta)",
    value: ({ rec }) => {
      const n = deriveNeuroImaging(rec);
      return n.count ? n.ctCount : "";
    },
  },
  {
    key: "peor_ecografia",
    label: "Peor hallazgo ecográfico",
    rule: "Mayor rango entre las ecografías: HIV IV > III > II > I > LPV > otro > sin hallazgos; «Pendiente» no cuenta",
    value: ({ rec }) => deriveNeuroImaging(rec).worstUs,
  },
  {
    key: "peor_rmn",
    label: "Peor hallazgo en RMN",
    rule: "Hemorragia parenquimatosa > LMPV quística > LMPV focal > otra lesión > sin hallazgos; «Pendiente» no cuenta",
    value: ({ rec }) => deriveNeuroImaging(rec).worstMri,
  },
  {
    key: "hiv",
    label: "HIV (alguna ecografía)",
    rule: "Alguna ecografía con HIV; «No» solo con al menos una ecografía informada",
    value: ({ rec }) => deriveNeuroImaging(rec).hiv,
  },
  {
    key: "hiv_grave",
    label: "HIV grado III–IV",
    rule: "Alguna ecografía con HIV grado III o IV",
    value: ({ rec }) => deriveNeuroImaging(rec).hivSevere,
  },
  {
    key: "lpv",
    label: "Leucomalacia periventricular",
    rule: "Alguna ecografía con LPV o RMN con LMPV",
    value: ({ rec }) => deriveNeuroImaging(rec).lpv,
  },
  {
    key: "estudios_electrofisiologicos",
    label: "Estudios electrofisiológicos (n)",
    rule: "EEG, EEGa y VideoEEG de la cronología neurológica",
    value: ({ rec }) => deriveElectro(rec).count || "",
  },
  {
    key: "crisis_electricas",
    label: "Crisis eléctricas (algún estudio)",
    rule: "Algún EEG, EEGa o VideoEEG con crisis eléctricas; «No» solo con al menos un estudio informado («Pendiente» no cuenta)",
    value: ({ rec }) => deriveElectro(rec).seizures,
  },
  // Sin observaciones: son texto libre y podrían identificar en la exportación anonimizada.
  {
    key: "diagnosticos_por_sistema",
    label: "Diagnósticos por sistema (internación)",
    rule: "Diagnósticos agregados en las pestañas de hospitalización",
    value: ({ rec }) =>
      systemDiagnoses(rec)
        .map((g) => g.items.map((r) => `${g.system}: ${sysDxText(r)}`).join("; "))
        .join("; "),
  },
  {
    key: "estadia_dias",
    label: "Días de internación",
    rule: "Ingreso a egreso (o a la fecha de corte)",
    value: ({ rec, asOf }) => stayDays(stayInput(rec, asOf)),
  },
  {
    key: "estado",
    label: "Estado",
    rule: "Internado, egresado o fallecido",
    value: ({ rec }) => rec.status || "",
  },
];

/** Reglas de las derivadas para el diccionario de datos. */
export const DERIVED_RULES = DERIVED_COLUMNS.map(({ key, label, rule }) => ({ key, label, rule }));

const joinCell = (v: FieldValue | readonly string[] | undefined): ExportCell =>
  Array.isArray(v) ? v.join("; ") : v === undefined || v === null ? "" : (v as ExportCell);

/** Fecha aaaa-mm-dd → mm/aaaa (pseudonimizada) o dd/mm/aaaa. */
const dateCell = (v: string, anon: boolean) => (anon ? `${v.slice(5, 7)}/${v.slice(0, 4)}` : fmtDate(v));

export function buildExportTable(records: readonly ClinicalRecord[], opts: ExportOptions): ExportTable {
  const anon = !!opts.anon;
  const fields = exportFields().filter(({ field }) => !(anon && IDENTIFYING.includes(field.key)));
  const lead: [string, string][] = anon
    ? [["codigo_anon", "Código pseudonimizado"]]
    : [
        ["id", "ID NeoSalud"],
        ["nombre", "Nombre"],
      ];
  const headers: [string, string][] = [
    ...lead,
    ...fields.map(({ field }): [string, string] => [field.key, field.label]),
    ...DERIVED_COLUMNS.map((d): [string, string] => [d.key, d.label]),
  ];
  const codeOf =
    opts.pseudonym ?? ((_r: ClinicalRecord, i: number) => `ANON-${String(i + 1).padStart(4, "0")}`);

  const rows = records.map((rec, idx) => {
    const s = stayInput(rec, opts.asOf);
    const ctx: Ctx = {
      rec,
      asOf: opts.asOf,
      levels: deriveLevelDays(rec, opts.asOf),
      resp: deriveRespiratory(rec.timelines.resp as unknown as RespEvent[], rec.coverage.resp as Coverage, s),
      cath: deriveCatheters(rec.timelines.cath as never, s),
      nutr: deriveNutrition(rec.timelines.nutr as never, rec.coverage.nutr as Coverage, s),
      rop: deriveRopWorst(rec.timelines.rop as never, rec.values.gaWeeks, rec.values.birthWeight),
    };
    // Contexto del esquema: lt36 y preterm dependen de la fecha de corte; kaiser y neocosur no ocultan
    // columnas (la columna existe aunque la calculadora no aplique, como en la maqueta).
    const schemaCtx = {
      kaiser: true,
      neocosur: true,
      lt36: appliesTo(rec, "lt36", opts.asOf),
      preterm: appliesTo(rec, "preterm", opts.asOf),
      ...timelineContext(rec.timelines),
    };
    const first: ExportCell[] = anon ? [codeOf(rec, idx)] : [rec.code, rec.fullName || ""];
    const primary = fields.map(({ field, section }): ExportCell => {
      if (!appliesTo(rec, section.applies, opts.asOf) || !conditionMet(rec.values, field.showIf, schemaCtx))
        return "NA";
      const v = joinCell(rec.values[field.key]);
      if (field.type !== "date" || !v) return v;
      return dateCell(String(v), anon);
    });
    const derived = DERIVED_COLUMNS.map((d): ExportCell => {
      const v = d.value(ctx);
      if (d.key === "aislamiento_desde" && typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v))
        return dateCell(v, anon);
      return joinCell(v as FieldValue);
    });
    return [...first, ...primary, ...derived];
  });
  return { headers, rows, derived: DERIVED_RULES };
}
