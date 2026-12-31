import { stayInput } from "./drafts";
import { dayOfLife, stayDays } from "./hospitalization";
import type { ClinicalRecord } from "./record";

// Tablas de controles seriados (portado de maqueta/timelines.js GROWTH, LABS y growthVelocities):
// evaluación nutricional con velocidades de crecimiento y exámenes quincenales del prematuro.

export type SeriesId = "growth" | "labs";
export type SeriesRow = Record<string, string | number | null | undefined>;
export type SeriesTable = Record<string, SeriesRow>;
export type SeriesData = { growth?: SeriesTable; labs?: SeriesTable };

type RowDef = { id: string; label: string; target: (rec: ClinicalRecord, stay: number) => number | null };
export type SeriesDef = {
  rows: readonly RowDef[];
  /** [clave, etiqueta, unidad] */
  inputs: readonly (readonly [string, string, string])[];
  /** Margen en días alrededor del día esperado (exámenes quincenales). */
  window?: number;
};

/** Día de vida en que cumple 36 semanas de edad gestacional corregida. */
function day36w(rec: ClinicalRecord): number | null {
  const ga = Number(rec.values.gaWeeks);
  return ga && ga < 36 ? (36 - ga) * 7 - (Number(rec.values.gaDays) || 0) : null;
}

export const GROWTH_SERIES: SeriesDef = {
  rows: [
    { id: "d7", label: "7 días", target: () => 7 },
    { id: "d14", label: "14 días", target: () => 14 },
    { id: "d28", label: "28 días", target: () => 28 },
    { id: "w36", label: "36 semanas EGC", target: day36w },
    { id: "alta", label: "Alta", target: (rec, stay) => (rec.dischargeDate ? stay : null) },
  ],
  inputs: [
    ["weight", "Peso", "g"],
    ["length", "Talla", "cm"],
    ["hc", "CC", "cm"],
    ["zWeight", "z peso", ""],
    ["zLength", "z talla", ""],
    ["zHc", "z CC", ""],
    ["milk", "Leche materna", "cc/kg/d"],
    ["formula", "Fórmula", "cc/kg/d"],
  ],
};

export const LABS_SERIES: SeriesDef = {
  rows: [15, 30, 45, 60, 75, 90, 105, 120].map((d) => ({ id: `d${d}`, label: `Día ${d}`, target: () => d })),
  inputs: [
    ["hto", "Hematocrito", "%"],
    ["hb", "Hemoglobina", "g/dL"],
    ["retic", "Reticulocitos", "%"],
    ["ca", "Calcio", "mg/dL"],
    ["p", "Fósforo", "mg/dL"],
    ["fal", "Fosfatasa alcalina", "U/L"],
    ["ggt", "GGT", "U/L"],
    ["rtp", "Reabs. tubular P", "%"],
    ["vitd", "Vitamina D", "ng/mL"],
    ["pth", "PTH", "pg/mL"],
    ["ferritin", "Ferritina", "ng/mL"],
    ["na", "Sodio", "mEq/L"],
    ["k", "Potasio", "mEq/L"],
    ["cl", "Cloro", "mEq/L"],
    ["bun", "BUN", "mg/dL"],
    ["creat", "Creatinina", "mg/dL"],
    ["alb", "Albúmina", "g/dL"],
    ["bt", "Bilirrubina total", "mg/dL"],
    ["bd", "Bilirrubina directa", "mg/dL"],
  ],
  window: 4,
};

export const SERIES: Readonly<Record<SeriesId, SeriesDef>> = { growth: GROWTH_SERIES, labs: LABS_SERIES };

/** Fecha (aaaa-mm-dd) de un día de vida. */
export function isoOfDay(birthDate: string | null, day: number): string | null {
  if (!birthDate) return null;
  return new Date(Date.parse(birthDate) + day * 86_400_000).toISOString().slice(0, 10);
}

export type SeriesRowView = {
  id: string;
  label: string;
  /** Día de vida esperado. */
  target: number;
  expectedDate: string | null;
  /** Todavía no llegó el día y no tiene dato. */
  future: boolean;
  /** Tomado fuera de la ventana: aviso con el día real. */
  outOfWindow: string | null;
};

/** Filas que existen para este paciente, con su día esperado y el aviso de ventana. */
export function seriesRows(
  id: SeriesId,
  rec: ClinicalRecord,
  table: SeriesTable,
  asOf: string,
): SeriesRowView[] {
  const def = SERIES[id];
  const birth = (rec.values.birthDate as string) || null;
  const stay = stayDays(stayInput(rec, asOf));
  const out: SeriesRowView[] = [];
  for (const r of def.rows) {
    const t = r.target(rec, stay);
    if (t === null) continue;
    const c = table[r.id] ?? {};
    const date = typeof c.date === "string" && c.date ? c.date : null;
    let outOfWindow: string | null = null;
    if (def.window && date) {
      const day = dayOfLife(birth, date);
      if (day !== null && Math.abs(day - t) > def.window)
        outOfWindow = `Tomado el día ${day}: fuera de la ventana ± ${def.window} días`;
    }
    out.push({
      id: r.id,
      label: r.label,
      target: t,
      expectedDate: isoOfDay(birth, t),
      future: t > stay && !date,
      outOfWindow,
    });
  }
  return out;
}

export type Velocity = { gkgd?: number; gweek?: number; lweek?: number; hcweek?: number };

const MEASURES = ["weight", "length", "hc"] as const;
type Measure = (typeof MEASURES)[number];

/**
 * Velocidades de crecimiento. Cada medida se compara con el último control que la trae (o el nacimiento):
 * un control solo con peso no acorta los días de la talla ni de la CC, y al revés. Ganancia en g/kg/día
 * por el método exponencial: 1000 · ln(P2/P1) / días.
 */
export function growthVelocities(rec: ClinicalRecord, table: SeriesTable): Record<string, Velocity> {
  const out: Record<string, Velocity> = {};
  const birth = (rec.values.birthDate as string) || null;
  const n = (v: unknown) => Number(v) || null;
  const last: Partial<Record<Measure, { day: number; value: number }>> = {};
  const remember = (k: Measure, day: number, value: number | null) => {
    if (value) last[k] = { day, value };
  };
  remember("weight", 0, n(rec.values.birthWeight));
  remember("length", 0, n(rec.values.birthLength));
  remember("hc", 0, n(rec.values.birthHc));
  for (const row of GROWTH_SERIES.rows) {
    const c = table[row.id];
    if (!c || !c.date) continue;
    const day = dayOfLife(birth, String(c.date)) ?? 0;
    /** Valor de este control, el anterior que lo trae y los días entre los dos. */
    const change = (k: Measure) => {
      const now = n(c[k]);
      const prev = last[k];
      return now && prev && day > prev.day ? { now, before: prev.value, days: day - prev.day } : null;
    };
    const perWeek = (x: { now: number; before: number; days: number }, digits: number) =>
      Number((((x.now - x.before) / x.days) * 7).toFixed(digits));
    const v: Velocity = {};
    const weight = change("weight");
    const length = change("length");
    const hc = change("hc");
    if (weight) {
      v.gkgd = Number(((1000 * Math.log(weight.now / weight.before)) / weight.days).toFixed(1));
      v.gweek = perWeek(weight, 0);
    }
    if (length) v.lweek = perWeek(length, 2);
    if (hc) v.hcweek = perWeek(hc, 2);
    out[row.id] = v;
    for (const k of MEASURES) remember(k, day, n(c[k]));
  }
  return out;
}
