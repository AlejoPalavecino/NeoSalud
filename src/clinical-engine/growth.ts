import { IG_VERY_PRETERM, type GrowthMetric } from "@/reference-data/intergrowth";
import { num } from "./format";

// Tamaño al nacer: Z-score, percentil y clasificación PEG/AEG/GEG.
// Implementado: INTERGROWTH-21st muy prematuros (24+0 a 32+6). Pendiente de datos oficiales:
// INTERGROWTH-21st 33+0 a 42+6 y Fenton 2025 (docs: odd/tasks/producto-etapa-1.md, TASK-002).

export type GrowthResult =
  | { status: "ok"; z: number; percentile: number; reference: string }
  | { status: "missing"; missing: string[] }
  | { status: "out_of_range"; reference: string; range: string }
  | { status: "unavailable"; reason: string };

/** Función de distribución normal estándar (Abramowitz-Stegun 7.1.26, error < 1,5e-7). */
export function normalCdf(z: number): number {
  const t = 1 / (1 + (0.3275911 * Math.abs(z)) / Math.SQRT2);
  const poly =
    t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const erf = 1 - poly * Math.exp(-(z * z) / 2);
  return z >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}

const UNITS: Record<GrowthMetric, string> = {
  weight: "peso (g)",
  length: "talla (cm)",
  hc: "perímetro cefálico (cm)",
};

/**
 * INTERGROWTH-21st muy prematuros. `value`: peso en gramos, talla y PC en cm.
 * Sexo indeterminado: no hay referencia por sexo, no se calcula.
 */
export function igVeryPreterm(
  metric: GrowthMetric,
  gaWeeks: unknown,
  gaDays: unknown,
  sex: unknown,
  value: unknown,
): GrowthResult {
  const w = num(gaWeeks);
  const d = num(gaDays);
  const v = num(value);
  const missing = [
    w === null ? "semanas de EG" : "",
    d === null ? "días de EG" : "",
    sex !== "M" && sex !== "F" ? "sexo (masculino o femenino)" : "",
    v === null ? UNITS[metric] : "",
  ].filter(Boolean);
  if (missing.length || w === null || d === null || v === null) return { status: "missing", missing };

  const reference = "INTERGROWTH-21st muy prematuros";
  const totalDays = w * 7 + d;
  if (totalDays < IG_VERY_PRETERM.minDays || totalDays > IG_VERY_PRETERM.maxDays)
    return { status: "out_of_range", reference, range: "24+0 a 32+6 semanas" };

  const c = IG_VERY_PRETERM[metric];
  const ga = totalDays / 7;
  const mu = c.intercept + c.sqrtGa * Math.sqrt(ga) + c.ga * ga + c.male * (sex === "M" ? 1 : 0);
  const y = c.log ? Math.log(v / 1000) : v;
  const z = (y - mu) / Math.sqrt(c.variance);
  return { status: "ok", z, percentile: normalCdf(z) * 100, reference };
}

/** PEG < P10, GEG > P90 (por peso). */
export function sizeForGestationalAge(percentile: number): "PEG" | "AEG" | "GEG" {
  return percentile < 10 ? "PEG" : percentile > 90 ? "GEG" : "AEG";
}
