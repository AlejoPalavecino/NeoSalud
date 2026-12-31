import {
  ELECTRO_TYPES,
  CATHETER_TYPES,
  DX_TIMELINE_IDS,
  MODALITY_OPTIONS,
  type DxTimelineId,
  ROP_STAGES,
  type RecordValue,
  type TimelineId,
} from "@/clinical-schema/timelines";
import { stayInput } from "./drafts";
import {
  dayOfLife,
  deriveCatheters,
  deriveNutrition,
  deriveRespiratory,
  deriveRopWorst,
  type Coverage,
  type RespEvent,
} from "./hospitalization";
import type { ClinicalRecord } from "./record";
import { respCurrent } from "./summary";
import type { NormalizedRecord } from "./timelines";
import { isActive } from "./unit";

// Cómo se muestra cada cronología (portado de maqueta/timelines.js «columns» y de maqueta/app.js
// timelineDerivedHtml y tlSortKey): columnas de la tabla y franja de datos calculados.

type Ctx = { birthDate: string | null; dischargeDate: string | null; asOf: string };
export type Column = readonly [header: string, cell: (r: NormalizedRecord, ctx: Ctx) => string];

const empty = (v: RecordValue | undefined) => v === "" || v === undefined || v === null;
const dash = (v: RecordValue | undefined) => (empty(v) ? "—" : String(v));
const fmt = (iso: RecordValue | undefined) =>
  typeof iso === "string" && iso ? iso.split("-").reverse().join("/") : "—";
const labelOf = (pairs: readonly (readonly [string, string])[], v: RecordValue | undefined) =>
  pairs.find((x) => x[0] === v)?.[1] ?? dash(v);
const joined = (parts: string[]) => parts.filter(Boolean).join(" · ") || "—";

/** Droga del ductus (no «Ninguno»): lleva número de ciclo (docs/12 D17). */
export const isDapDrug = (v: RecordValue | undefined) => !empty(v) && v !== "Ninguno";

/** Hallazgo de un estudio de neuroimagen según su tipo (en la TAC es texto libre). */
export function neuroFinding(r: NormalizedRecord): string {
  const v =
    r.type === "Ecografía cerebral"
      ? r.usFinding
      : r.type === "Resonancia magnética"
        ? r.mriFinding
        : ELECTRO_TYPES.includes(String(r.type ?? ""))
          ? r.eegFinding
          : r.ctFinding;
  return empty(v) ? "" : String(v);
}

// Unidad del valor de laboratorio según la alteración (maqueta/timelines.js metabUnit).
const METAB_UNIT: Readonly<Record<string, string>> = {
  natremia: "mEq/L",
  calcemia: "mg/dL",
  fosfatemia: "mg/dL",
  magnesemia: "mg/dL",
  glucemia: "mg/dL",
};
export function metabUnit(alteration: RecordValue | undefined): string {
  const a = String(alteration ?? "").toLowerCase();
  const k = Object.keys(METAB_UNIT).find((x) => a.endsWith(x));
  return k ? (METAB_UNIT[k] ?? "") : "";
}

const DX_COLUMNS: Column[] = [
  ["Día", (r) => `D${dash(r.day)}`],
  ["Fecha", (r) => fmt(r.date)],
  ["Diagnóstico", (r) => dash(r.dx)],
  [
    "Código",
    (r) =>
      r.cie ? `CIE-10 ${r.cie}${r.snomed ? ` · SNOMED CT ${r.snomed}` : ""}` : "Texto libre, sin código",
  ],
  ["Observaciones", (r) => dash(r.notes)],
];

export const TIMELINE_COLUMNS: Readonly<Record<TimelineId, readonly Column[]>> = {
  resp: [
    ["Día", (r) => `D${dash(r.day)}`],
    ["Fecha", (r) => fmt(r.date) + (r.precision === "Fecha y hora" && r.time ? ` ${r.time}` : "")],
    ["Evento", (r) => dash(r.event)],
    ["Modalidad", (r) => (r.modality ? labelOf(MODALITY_OPTIONS, r.modality) : "Falta elegir")],
    ["FiO₂", (r) => (r.fio2 ? `${r.fio2}%` : "—")],
    [
      "Parámetros",
      (r) =>
        joined([
          r.flow ? `${r.flow} L/min` : "",
          r.peep ? `PEEP ${r.peep}` : "",
          r.ino === "Sí" ? `iNO${r.inoPpm ? ` ${r.inoPpm} ppm` : ""}` : "",
        ]),
    ],
  ],
  nutr: [
    ["Día", (r) => `D${dash(r.day)}`],
    ["Fecha", (r) => fmt(r.date)],
    ["Vía", (r) => dash(r.route)],
    ["Evento", (r) => dash(r.event) + (r.supplement ? ` · ${r.supplement}` : "")],
    [
      "Leche / aporte",
      (r) =>
        joined([
          r.milk && r.specialFormula
            ? `${r.milk} (${String(r.specialFormula).toLowerCase()})`
            : r.milk
              ? String(r.milk)
              : "",
          r.ccKg ? `${r.ccKg} cc/kg/d` : "",
        ]),
    ],
    ["Observaciones", (r) => dash(r.detail)],
  ],
  iaas: [
    ["Día", (r) => `D${dash(r.day)}`],
    ["Cuadro", (r) => dash(r.syndrome)],
    ["Foco", (r) => dash(r.focus)],
    [
      "Germen",
      (r) =>
        (r.germ === "Otro (detallar)" ? dash(r.germOther) : dash(r.germ)) +
        (r.cultureConfirmed === "Sí" ? " · cultivo +" : ""),
    ],
    ["Antibióticos", (r) => [r.abx1, r.abx2].filter((x) => !empty(x)).join(" + ") || "—"],
    ["Días", (r) => (!empty(r.days) ? `${r.days} d` : "—")],
  ],
  cath: [
    [
      "Tipo",
      (r) => labelOf(CATHETER_TYPES, r.type) + (r.type === "Otro" && r.typeOther ? ` (${r.typeOther})` : ""),
    ],
    ["Instalación", (r) => `${fmt(r.insertDate)} · D${dash(r.insertDay)}`],
    ["Retiro", (r) => (r.removeDate ? `${fmt(r.removeDate)} · D${r.removeDay}` : "En uso")],
    [
      "Días",
      (r, c) => {
        // Sin retiro: sigue colocado hasta el egreso o la fecha de corte.
        const end = !empty(r.removeDay)
          ? Number(r.removeDay)
          : (dayOfLife(c.birthDate, c.dischargeDate || c.asOf) ?? 0);
        return `${Math.max(0, end - Number(r.insertDay || 0))} d`;
      },
    ],
    ["Sitio", (r) => dash(r.site)],
    ["Complicaciones", (r) => dash(r.complication)],
  ],
  tx: [
    ["Día", (r) => `D${dash(r.day)}`],
    ["Fecha", (r) => fmt(r.date)],
    ["Hemocomponente", (r) => dash(r.component)],
    ["Motivo", (r) => dash(r.indication)],
    ["Volumen", (r) => joined([r.mlKg ? `${r.mlKg} cc/kg` : "", r.ml ? `${r.ml} mL` : ""])],
    ["Reacción", (r) => dash(r.reaction)],
  ],
  rop: [
    ["Día", (r) => `D${dash(r.day)}`],
    ["Fecha", (r) => fmt(r.date)],
    ["Estadio", (r) => labelOf(ROP_STAGES, empty(r.stage) ? "" : String(r.stage))],
    ["Zona", (r) => dash(r.zone)],
    ["Plus", (r) => dash(r.plus)],
    ["Tratamiento", (r) => dash(r.treatment)],
  ],
  surg: [
    ["Día", (r) => `D${dash(r.day)}`],
    ["Fecha", (r) => fmt(r.date)],
    ["Cirugía", (r) => dash(r.procedure)],
    ["Observaciones", (r) => dash(r.outcome)],
  ],
  cardio: [
    ["Día", (r) => `D${dash(r.day)}`],
    ["Fecha", (r) => fmt(r.date)],
    ["Eco", (r) => dash(r.echo)],
    [
      "Ductus",
      (r) =>
        r.dap === "Sí"
          ? [
              "Sí",
              isDapDrug(r.dapTx)
                ? `${r.dapTx}${empty(r.dapCycle) ? " (sin n.º de ciclo)" : ` ciclo ${r.dapCycle}`}`
                : "",
              r.dapInvasive && r.dapInvasive !== "No" ? String(r.dapInvasive) : "",
            ]
              .filter(Boolean)
              .join(" · ")
          : dash(r.dap),
    ],
    [
      "Función ventricular / HTP",
      (r) => `${r.ventDysf === "Sí" ? "Alterada" : r.ventDysf === "No" ? "Normal" : "—"} / ${dash(r.htp)}`,
    ],
    [
      "DVA",
      (r) =>
        r.dva === "Sí"
          ? `Sí${r.dvaDrugs ? ` (${r.dvaDrugs})` : ""}${r.dvaEnd ? ` · hasta ${fmt(r.dvaEnd)}` : ""}`
          : dash(r.dva),
    ],
    ["Observaciones", (r) => dash(r.notes)],
  ],
  neuroimg: [
    ["Día", (r) => `D${dash(r.day)}`],
    ["Fecha", (r) => fmt(r.date)],
    ["Estudio", (r) => dash(r.type)],
    ["Hallazgo", (r) => dash(neuroFinding(r))],
    ["Observaciones", (r) => dash(r.notes)],
  ],
  metab: [
    ["Día", (r) => `D${dash(r.day)}`],
    ["Fecha", (r) => fmt(r.date)],
    ["Alteración", (r) => dash(r.alteration)],
    [
      "Tratamiento",
      (r) => {
        if (r.alteration === "Hipoglucemia") {
          const given = [
            r.bolus === "Sí" ? "bolo EV" : "",
            r.flowUp === "Sí" ? "aumento del flujo" : "",
            r.glucagon === "Sí" ? "glucagón" : "",
          ].filter(Boolean);
          if (given.length) return given.join(" · ");
          return [r.bolus, r.flowUp, r.glucagon].every((v) => v === "No") ? "Sin tratamiento EV" : "—";
        }
        if (r.alteration === "Hiperglucemia")
          return r.insulin === "Sí" ? "Insulina" : r.insulin === "No" ? "Sin insulina" : "—";
        return "—";
      },
    ],
    ["Valor", (r) => (empty(r.labValue) ? "—" : `${r.labValue} ${metabUnit(r.alteration)}`.trim())],
    ["Observaciones", (r) => dash(r.notes)],
  ],
  ...(Object.fromEntries(DX_TIMELINE_IDS.map((id) => [id, DX_COLUMNS])) as Record<DxTimelineId, Column[]>),
};

/** Orden de la tabla: por día (y hora, si la hay); los registros sin día van al final. */
export function timelineSortKey(r: NormalizedRecord): number {
  const d = r.day !== undefined ? r.day : r.insertDay;
  return (
    (empty(d) ? 1e9 : Number(d)) +
    (typeof r.time === "string" && r.time ? Number(r.time.replace(":", "")) / 1e5 : 0)
  );
}

export function sortedTimeline(list: readonly NormalizedRecord[]): NormalizedRecord[] {
  return [...list].sort((a, b) => timelineSortKey(a) - timelineSortKey(b));
}

/** Franja de datos calculados sobre la tabla de cada cronología. */
export function timelineDerived(id: TimelineId, rec: ClinicalRecord, asOf: string): [string, string][] {
  const s = stayInput(rec, asOf);
  const t = rec.timelines;
  switch (id) {
    case "resp": {
      const r = deriveRespiratory(t.resp as unknown as RespEvent[], rec.coverage.resp as Coverage, s);
      return [
        [isActive(rec) ? "Soporte actual" : "Soporte al egreso", respCurrent(rec) || "Sin registro"],
        ["Oxígeno", `${r.totals.o2} d`],
        ["CPAP", `${r.totals.cpap} d`],
        ["VNI", `${r.totals.vni} d`],
        ["VMC", `${r.totals.vmc} d`],
        ["VAFO", `${r.totals.vafo} d`],
        ["iNO", `${r.totals.ino} d`],
        ["Cánula bajo / alto flujo", `${r.totals.cn} / ${r.totals.cnaf} d`],
        ["FiO₂ máx. 24 h", r.maxFio224 ? `${r.maxFio224}%` : "Sin dato"],
        ["O₂ al día 28", r.o2Day28],
        ["O₂ a las 36 sem", r.o2At36w],
        ["DBP Jensen (calculada)", r.jensen],
        ["DBP Bancalari (calculada)", r.bancalari],
      ];
    }
    case "nutr": {
      const n = deriveNutrition(t.nutr as never, rec.coverage.nutr as Coverage, s);
      return [
        ["Días de parenteral", `${n.nptDays} d`],
        ["Inicio enteral", n.enteralStartDay !== null ? `día ${n.enteralStartDay}` : "Sin dato"],
        [
          "Inició con leche materna",
          n.startedHumanMilk === null ? "Sin dato" : n.startedHumanMilk ? "Sí" : "No",
        ],
        ["100 cc/kg/día", n.day100cc !== null ? `día ${n.day100cc}` : "Aún no"],
        // Sin el evento, «No» solo si la cronología está completa al corte (no se deduce un «No» falso).
        [
          "Fortificación",
          n.fortificationDay !== null ? `día ${n.fortificationDay}` : n.complete ? "No" : "Sin registro",
        ],
        ["Probióticos", n.probioticsDay !== null ? `día ${n.probioticsDay}` : "Sin registro"],
      ];
    }
    case "cath": {
      const c = deriveCatheters(t.cath as never, s);
      return [
        ["Días-catéter", `${c.totalDays} d`],
        ["CVU", `${c.byType.CVU} d`],
        ["CAU", `${c.byType.CAU} d`],
        ["PICC", `${c.byType.PICC} d`],
        ["CVC", `${c.byType.CVC} d`],
      ];
    }
    case "rop":
      return [
        [
          "Peor resultado",
          deriveRopWorst(t.rop as never, rec.values.gaWeeks, rec.values.birthWeight).summary,
        ],
      ];
    case "iaas":
      return [
        ["Episodios", String(t.iaas.length)],
        [
          "Sepsis tardía",
          t.iaas.some((e) => e.syndrome === "Sepsis")
            ? "Sí"
            : rec.coverage.iaas === "completa"
              ? "No"
              : "Sin registro",
        ],
        ["Asociadas a catéter", String(t.iaas.filter((e) => e.catheterRelated === "Sí").length)],
      ];
    case "tx":
      return [["Transfusiones", String(t.tx.length)]];
    case "surg":
      return [["Cirugías", String(t.surg.length)]];
    default:
      // Diagnósticos por sistema: sin franja de datos calculados.
      return [];
  }
}

/**
 * Respuesta anterior a la cronología que no pasó a evento (docs/12 D14): se muestra sobre la tabla
 * para que no se pierda de vista. Vacío si no hay.
 */
export function timelineLegacyNote(id: TimelineId, rec: ClinicalRecord): string {
  const prior = (k: string) => rec.prior?.[k] ?? "";
  if (id === "metab" && prior("hypoglycemia"))
    return `Dato anterior a la cronología: «Hipoglucemia: ${prior("hypoglycemia")}». Se conserva tal cual y no dice nada de las demás alteraciones.`;
  if (id === "cardio" && prior("cardio.echo"))
    return `Dato anterior a la cronología: «Ecocardiograma realizado: ${prior("cardio.echo")}». Se conserva tal cual; si se hizo después, agregá el evento.`;
  if (id === "neuroimg") {
    const old = [
      prior("neuro.usDone") ? `«Ecografía cerebral realizada: ${prior("neuro.usDone")}»` : "",
      prior("neuro.mriDone") ? `«Resonancia magnética realizada: ${prior("neuro.mriDone")}»` : "",
    ].filter(Boolean);
    if (old.length)
      return `Dato anterior a la cronología: ${old.join(" y ")}. Se conserva tal cual; si se hizo después, agregá el estudio.`;
  }
  return "";
}
