import { num } from "./format";
import type { SeriesTable } from "./series";

// Peso con el que se calculan las indicaciones (docs/15 PED-47): la primera semana, el del nacimiento;
// desde el día 8, el último peso medido, y hay que confirmarlo. La maqueta además permite que un médico
// defina otro; el producto todavía no.

/** Hasta este día de vida se usa el peso al nacer (nacimiento = día 0). */
export const BIRTH_WEIGHT_DAYS = 7;
const MIN_G = 300;
const MAX_G = 10_000;

export type WorkingWeight = {
  kind: "nacimiento" | "real";
  grams: number;
  /** Fecha del peso (aaaa-mm-dd); vacía si no consta. */
  date: string;
  /** Pasada la primera semana, el peso lo confirma el médico. */
  needsConfirmation: boolean;
};

export const usableWeight = (g: unknown): g is number =>
  typeof g === "number" && Number.isFinite(g) && g >= MIN_G && g <= MAX_G;

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** Sin ningún peso cargado, null: nunca se supone uno. */
export function workingWeight(
  birth: { date: unknown; weight: unknown },
  growth: SeriesTable | undefined,
  asOf: string,
): WorkingWeight | null {
  const birthDate = typeof birth.date === "string" ? birth.date : "";
  const birthG = num(birth.weight);
  const atBirth = birthG === null ? null : { grams: birthG, date: birthDate };
  const day = birthDate ? daysBetween(birthDate, asOf) : null;
  if (day !== null && day <= BIRTH_WEIGHT_DAYS && atBirth)
    return { kind: "nacimiento", ...atBirth, needsConfirmation: false };
  const last = Object.values(growth ?? {})
    .flatMap((row) => {
      const grams = num(row.weight);
      return grams !== null && typeof row.date === "string" && row.date && row.date <= asOf
        ? [{ grams, date: row.date }]
        : [];
    })
    .reduce<{ grams: number; date: string } | null>((a, w) => (a && a.date >= w.date ? a : w), null);
  if (last) return { kind: "real", ...last, needsConfirmation: true };
  return atBirth ? { kind: "nacimiento", ...atBirth, needsConfirmation: true } : null;
}
