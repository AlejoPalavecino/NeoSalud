import { stayInput } from "./drafts";
import { fmtDate, fmtGa, fmtWeight, num } from "./format";
import {
  deriveNutrition,
  deriveRespiratory,
  stayDays,
  type Coverage,
  type RespEvent,
} from "./hospitalization";
import type { ClinicalRecord } from "./record";
import { growthVelocities, type SeriesTable } from "./series";
import { computeStatistics, type Statistics } from "./statistics";
import { ISOLATION_TYPES, levelDays, levelMoveKind } from "./care-levels";

// Datos de cada pestaña de Estadísticas (portados de maqueta/app.js statsTabHtml y statsPatientRows).
// Cada número dice sobre cuántos bebés se calcula; lo que no tiene el dato no se cuenta como sano.

/** Registro de la cohorte con su tabla de evaluación nutricional seriada (para la ganancia de peso). */
export type CohortRecord = ClinicalRecord & { growth?: SeriesTable };

/** Barra: etiqueta, cantidad y nota opcional (p. ej. «de 12 cunas»). */
export type Bar = { label: string; n: number; note?: string };
/** Fracción con su denominador explícito. */
export type Frac = { yes: number; of: number };

const isActive = (r: ClinicalRecord) => r.status === "hospitalizado" || r.status === "ingreso_incompleto";
const ga = (r: ClinicalRecord) => num(r.values.gaWeeks);
const bw = (r: ClinicalRecord) => num(r.values.birthWeight);
const respOf = (r: ClinicalRecord, asOf: string) =>
  deriveRespiratory(
    r.timelines.resp as unknown as RespEvent[],
    r.coverage.resp as Coverage,
    stayInput(r, asOf),
  );

/** Mediana de la maqueta: ignora vacíos; con cantidad par, promedio redondeado a 1 decimal. */
export function median(values: readonly (number | null | undefined)[]): number | null {
  const a = values
    .filter((x): x is number => x !== null && x !== undefined && !Number.isNaN(x))
    .sort((x, y) => x - y);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m]! : Number(((a[m - 1]! + a[m]!) / 2).toFixed(1));
}

/** Cuenta por categoría, de mayor a menor (empates en orden de aparición, como la maqueta). */
function countBy(items: readonly unknown[]): Bar[] {
  const m = new Map<string, number>();
  for (const k of items) if (k) m.set(String(k), (m.get(String(k)) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([label, n]) => ({ label, n }));
}

export const GA_BINS: readonly [string, (g: number) => boolean][] = [
  ["< 24 sem", (g) => g < 24],
  ["24–27+6", (g) => g >= 24 && g < 28],
  ["28–31+6", (g) => g >= 28 && g < 32],
  ["32–36+6", (g) => g >= 32 && g < 37],
  ["≥ 37 sem", (g) => g >= 37],
];
export const WT_BINS: readonly [string, (w: number) => boolean][] = [
  ["< 1.000 g", (w) => w < 1000],
  ["1.000–1.499 g", (w) => w >= 1000 && w < 1500],
  ["1.500–2.499 g", (w) => w >= 1500 && w < 2500],
  ["≥ 2.500 g", (w) => w >= 2500],
];

export function populationTab(
  cohort: readonly ClinicalRecord[],
  asOf: string,
  sectors: readonly { id: string; name: string; rank?: number }[],
) {
  const knownGa = cohort.filter((r) => ga(r) !== null);
  const knownWt = cohort.filter((r) => bw(r) !== null);
  const stays = cohort.filter((r) => !isActive(r)).map((r) => stayDays(stayInput(r, asOf)));
  const sexOf = (r: ClinicalRecord) => r.values.sex;
  return {
    n: cohort.length,
    preterm: knownGa.filter((r) => ga(r)! < 37).length,
    knownGa: knownGa.length,
    gaBins: GA_BINS.map(([label, fn]) => ({ label, n: knownGa.filter((r) => fn(ga(r)!)).length })),
    knownWt: knownWt.length,
    wtBins: WT_BINS.map(([label, fn]) => ({ label, n: knownWt.filter((r) => fn(bw(r)!)).length })),
    outcome: [
      { label: "Internados", n: cohort.filter(isActive).length },
      { label: "Egresados vivos", n: cohort.filter((r) => r.status === "egresado").length },
      { label: "Fallecidos", n: cohort.filter((r) => r.status === "fallecido").length },
    ],
    sex: [
      { label: "Femenino", n: cohort.filter((r) => sexOf(r) === "F").length },
      { label: "Masculino", n: cohort.filter((r) => sexOf(r) === "M").length },
      { label: "Sin consignar", n: cohort.filter((r) => !sexOf(r) || sexOf(r) === "I").length },
    ],
    origin: [
      { label: "Intramuros", n: cohort.filter((r) => r.values.origin === "Intramuros").length },
      {
        label: "Derivados",
        n: cohort.filter((r) => r.values.origin === "Derivado de otra institución").length,
      },
    ],
    stays: stays.length
      ? {
          count: stays.length,
          mean: Number((stays.reduce((a, b) => a + b, 0) / stays.length).toFixed(1)),
          median: median(stays)!,
          min: Math.min(...stays),
          max: Math.max(...stays),
        }
      : null,
    sectors: sectors.map((s) => ({
      label: s.name,
      n: cohort.filter((r) => isActive(r) && r.sector === s.id).length,
    })),
    levels: careLevelStats(cohort, asOf, sectors),
  };
}

/** Días-paciente por nivel, cambios de nivel y aislamiento de los internados (maqueta viewEstadisticas). */
export function careLevelStats(
  cohort: readonly ClinicalRecord[],
  asOf: string,
  levels: readonly { id: string; name: string; rank?: number }[],
) {
  const days: Record<string, number> = {};
  for (const r of cohort)
    for (const [k, v] of Object.entries(levelDays(r, asOf))) days[k] = (days[k] ?? 0) + v;
  const ranked = levels.map((l) => ({ ...l, rank: l.rank ?? 99 }));
  const moves = cohort.flatMap((r) => (r.levelHistory ?? []).filter((h) => h.from));
  const active = cohort.filter(isActive);
  const iso = active.filter((r) => r.isolation?.active);
  return {
    days: levels.map((l) => ({ label: l.name, n: days[l.id] ?? 0 })),
    totalDays: Object.values(days).reduce((a, b) => a + b, 0),
    moves: moves.length,
    escalations: moves.filter((h) => levelMoveKind(h.from, h.level, ranked) === "Escalada").length,
    activeCount: active.length,
    isolated: iso.length,
    // Cada precaución cuenta por separado (un paciente puede tener varias). Los aislamientos sin
    // precaución registrada (migrados de la versión vieja) se muestran aparte; no se inventa el tipo.
    isolationByType: [
      ...ISOLATION_TYPES.map((t) => ({
        label: t as string,
        n: iso.filter((r) => r.isolation?.types.includes(t)).length,
      })),
      { label: "Precaución sin registrar", n: iso.filter((r) => !r.isolation?.types.length).length },
    ].filter((b) => b.n),
    isolationByLevel: levels
      .map((l) => ({ label: l.name, n: iso.filter((r) => r.sector === l.id).length }))
      .filter((b) => b.n),
  };
}

export const SUPPORTS = [
  ["Oxígeno", "o2"],
  ["CPAP", "cpap"],
  ["Cánula nasal bajo flujo", "cn"],
  ["Cánula nasal alto flujo", "cnaf"],
  ["VNI (NIPPV / BiPAP)", "vni"],
  ["Ventilación mecánica convencional", "vmc"],
  ["Alta frecuencia (VAFO)", "vafo"],
] as const;

export function respiratoryTab(cohort: readonly ClinicalRecord[], asOf: string) {
  const resp = cohort.map((r) => ({ r, d: respOf(r, asOf) }));
  const withEvents = resp.filter((x) => x.d.eventCount);
  const surfKnown = cohort.filter((r) => r.values.surfactant === "Sí" || r.values.surfactant === "No");
  const dbpPop = resp.filter((x) => ga(x.r) !== null && ga(x.r)! < 32);
  return {
    withEvents: withEvents.length,
    supports: SUPPORTS.map(([label, k]) => {
      const got = withEvents.filter((x) => x.d.totals[k] > 0);
      return {
        label,
        received: { yes: got.length, of: withEvents.length } as Frac,
        days: got.reduce((a, x) => a + x.d.totals[k], 0),
        median: got.length ? median(got.map((x) => x.d.totals[k])) : null,
      };
    }),
    surfactant: {
      yes: surfKnown.filter((r) => r.values.surfactant === "Sí").length,
      of: surfKnown.length,
    } as Frac,
    complete: { yes: cohort.filter((r) => r.coverage.resp === "completa").length, of: cohort.length } as Frac,
    fio2Median: median(resp.map((x) => x.d.maxFio224)),
    dbpPop: dbpPop.length,
    jensen: countBy(dbpPop.map((x) => x.d.jensen)),
  };
}

export function infectionsTab(cohort: readonly ClinicalRecord[]) {
  const eps = cohort.flatMap((r) => r.timelines.iaas);
  return {
    episodes: eps.length,
    syndromes: countBy(eps.map((e) => e.syndrome)),
    germs: countBy(eps.map((e) => (e.germ === "Otro (detallar)" ? e.germOther || "Otro" : e.germ))),
    earlyGerms: countBy(cohort.map((r) => r.values.earlySepsisGerm)),
    antibiotics: countBy(eps.flatMap((e) => [e.abx1, e.abx2])).slice(0, 8),
  };
}

export function nutritionTab(cohort: readonly CohortRecord[], asOf: string) {
  const nut = cohort.map((r) =>
    deriveNutrition(r.timelines.nutr as never, r.coverage.nutr as Coverage, stayInput(r, asOf)),
  );
  const npt = nut.filter((x) => x.nptDays > 0);
  const gains = cohort
    .map((r) => growthVelocities(r, r.growth ?? {}).d28?.gkgd ?? null)
    .filter((x): x is number => x !== null);
  const alive = cohort.filter((r) => r.status === "egresado");
  const sipKnown = cohort.filter((r) => r.values.sip === "Sí" || r.values.sip === "No");
  return {
    n: cohort.length,
    parenteral: { yes: npt.length, of: cohort.length } as Frac,
    nptDaysMedian: npt.length ? median(npt.map((x) => x.nptDays)) : null,
    enteralStartMedian: median(nut.map((x) => x.enteralStartDay)),
    day100ccMedian: median(nut.map((x) => x.day100cc)),
    humanMilk: {
      yes: nut.filter((x) => x.startedHumanMilk === true).length,
      of: nut.filter((x) => x.startedHumanMilk !== null).length,
    } as Frac,
    fortification: { yes: nut.filter((x) => x.fortificationDay !== null).length, of: cohort.length } as Frac,
    gains: gains.length
      ? {
          count: gains.length,
          median: median(gains)!,
          under15: { yes: gains.filter((g) => g < 15).length, of: gains.length } as Frac,
        }
      : null,
    aliveCount: alive.length,
    feeding: countBy(alive.map((r) => r.values.feeding || "Sin consignar")),
    necSurgery: cohort.filter((r) => r.values.necSurgery === "Sí").length,
    sip: { yes: sipKnown.filter((r) => r.values.sip === "Sí").length, of: sipKnown.length } as Frac,
  };
}

export const GA_GROUPS: readonly [string, (g: number) => boolean][] = [
  ["< 28 sem", (g) => g < 28],
  ["28–31+6", (g) => g >= 28 && g < 32],
  ["32–36+6", (g) => g >= 32 && g < 37],
  ["≥ 37 sem", (g) => g >= 37],
];

/** Morbilidad por grupo de EG: la estadística completa de cada grupo y del total. */
export function byGaTab(cohort: readonly ClinicalRecord[], asOf: string) {
  const groups = GA_GROUPS.map(([label, fn]) => {
    const sub = cohort.filter((r) => ga(r) !== null && fn(ga(r)!));
    return { label, n: sub.length, stats: computeStatistics(sub, {}, asOf) };
  });
  return { groups, total: { n: cohort.length, stats: computeStatistics(cohort, {}, asOf) } };
}

export type PatientRow = {
  code: string;
  name: string;
  ga: string;
  weight: string;
  sex: string;
  admit: string;
  days: number;
  status: string;
  dbp: string;
  late: string;
  nec: string;
};

export function patientRows(cohort: readonly ClinicalRecord[], asOf: string): PatientRow[] {
  return cohort.map((r) => {
    const d = respOf(r, asOf);
    const late = r.timelines.iaas.some((e) => e.syndrome === "Sepsis");
    const v = r.values;
    return {
      code: r.code,
      name: r.fullName,
      ga: fmtGa(v.gaWeeks, v.gaDays, "—"),
      weight: fmtWeight(v.birthWeight, "—"),
      sex: v.sex === "F" ? "F" : v.sex === "M" ? "M" : "—",
      admit: (typeof v.admitDate === "string" && fmtDate(v.admitDate)) || "—",
      days: stayDays(stayInput(r, asOf)),
      status: r.status,
      dbp:
        d.hasDbp === true ? "Sí" : d.hasDbp === false ? "No" : d.hasDbp === "na" ? "No aplica" : "Pendiente",
      late: late ? "Sí" : r.coverage.iaas === "completa" ? "No" : "Sin confirmar",
      nec: typeof v.nec === "string" && v.nec ? v.nec : "Sin dato",
    };
  });
}

/** Fracción como la muestra la maqueta: «3/10 (30%)» o «Sin evaluables». */
export const fmtFrac = (f: Frac) =>
  f.of ? `${f.yes}/${f.of} (${Math.round((f.yes / f.of) * 1000) / 10}%)` : "Sin evaluables";
/** Porcentaje redondeado o «—». */
export const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

export type { Statistics };
