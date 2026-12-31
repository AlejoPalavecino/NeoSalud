// Formatos de presentación compartidos por pantallas, borradores y PDF.
// Portado de maqueta/engine.js (num, fmtDate, fmtGa, fmtWeight).

/** Texto que se muestra cuando un dato no fue registrado. Nunca se reemplaza por «normal» ni por 0. */
export const MISSING = "Sin responder";

/**
 * Convierte un valor cargado en número. Un valor vacío es «sin dato» (null), nunca 0:
 * Number("") devolvería 0 y haría pasar a un paciente sin EG como prematuro extremo.
 */
export function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Fecha ISO a formato argentino: 2026-07-28 → 28/07/2026 (conserva la hora si viene). */
export function fmtDate(v: string | null | undefined): string {
  if (!v) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})(.*)$/.exec(v);
  return m ? `${m[3]}/${m[2]}/${m[1]}${m[4]}` : v;
}

/** Edad gestacional: 24 y 2 → «24+2»; sin semanas → «Sin responder». */
export function fmtGa(weeks: unknown, days: unknown, missing: string = MISSING): string {
  const w = num(weeks);
  if (w === null) return missing;
  const d = num(days);
  return d === null ? `${w}` : `${w}+${d}`;
}

/** Peso en gramos con separador de miles argentino: 1120 → «1.120 g». */
export function fmtWeight(g: unknown, missing: string = MISSING): string {
  const w = num(g);
  if (w === null) return missing;
  return `${w.toLocaleString("es-AR")} g`;
}

/** Suma días a una fecha aaaa-mm-dd. */
export function addDays(iso: string, days: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Cantidad con un decimal, como la hoja de referencia del servicio, y dos por debajo de 1 (médico,
 * 29/12/2026; docs/17 PED-63). Si dos tampoco alcanzan, los que hagan falta: una dosis no se muestra como 0.
 */
export function fmtAmount(v: number): string {
  const a = Math.abs(v);
  // 1 + 1e-9: toFixed redondea para abajo los medios que en binario quedan apenas cortos.
  return (v * (1 + 1e-9))
    .toFixed(a >= 1 ? 1 : a > 0 && a < 0.005 ? 4 : 2)
    .replace(/\.?0+$/, "")
    .replace(".", ",");
}
