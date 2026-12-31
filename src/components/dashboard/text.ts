import { isoOf, type Change, type Indicator, type Period } from "@/clinical-engine/indicators";

// Textos del Tablero (portado de maqueta/dashboard.js): números, casos, cambios y períodos.

const MONTHS =
  "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(" ");
export const monthOf = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1]!;
export const monthName = (ym: string) => `${monthOf(ym)} de ${ym.slice(0, 4)}`;

export function f1(v: number, digits = 1): string {
  const t = Number(v.toFixed(digits));
  return (Object.is(t, -0) ? 0 : t).toLocaleString("es-AR", { maximumFractionDigits: digits });
}
export const plural = (n: number, one: string, many: string) => `${f1(n)} ${n === 1 ? one : many}`;

const SUFFIX: Partial<Record<Indicator["unit"], string>> = { pct: " %", mil: " por mil" };
/** «64 %», «38,3 días», «0,83». Sin valor, «—». */
export function fmtValue(x: Indicator): string {
  if (x.value === null) return "—";
  if (x.unit === "days") return plural(x.value, "día", "días");
  return `${f1(x.value, x.unit === "turn" ? 2 : 1)}${SUFFIX[x.unit] ?? ""}`;
}
/** «169 de 264», o por qué no se calcula. */
export const fmtCases = (x: Indicator) =>
  x.value === null
    ? x.why
    : x.d === null || x.n === null || x.unit === "avg"
      ? ""
      : `${f1(x.n)} de ${f1(x.d)}`;

export function fmtChange(c: Change | null): string {
  if (!c) return "";
  if (c.kind === "nc") return "antes 0: sin comparación";
  const v = f1(Math.abs(c.value));
  if (v === "0") return "sin cambios";
  const unit = c.kind === "pct" ? " %" : c.kind === "pm" ? " por mil" : v === "1" ? " punto" : " puntos";
  return `${c.value > 0 ? "+" : "−"}${v}${unit}`;
}

/** «1 al 22 de noviembre de 2026». */
export function rangeText(per: Pick<Period, "from" | "to">): string {
  const a = isoOf(per.from);
  const b = isoOf(per.to);
  const day = (iso: string) => Number(iso.slice(8));
  return a.slice(0, 7) === b.slice(0, 7)
    ? `${day(a)} al ${day(b)} de ${monthName(a)}`
    : `${day(a)} de ${monthName(a)} al ${day(b)} de ${monthName(b)}`;
}
