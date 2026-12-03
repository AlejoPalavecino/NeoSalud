import { diffDays } from "./hospitalization";

// Niveles de cuidado y aislamiento (portado de maqueta/data.js y app.js: SECTORS, ISOLATION_TYPES,
// levelRank, levelMoveKind, levelDays, isolationText, normalizeLevel). El paciente se clasifica por lo
// que requiere, no por el lugar físico; el aislamiento es aparte y puede indicarse en cualquier nivel.

export type CareLevel = {
  id: string;
  /** Nombre corto: «UTI 1». */
  name: string;
  /** Nombre completo: «Terapia intermedia de alto requerimiento». */
  description?: string | null;
  /** 1 = mayor complejidad (UCI). */
  rank: number;
};

/** Un período del recorrido: desde `date` en `level`, viniendo de `from` (vacío en el ingreso). */
export type LevelStep = { date: string; level: string; from: string | null; reason: string | null };

export type Isolation = { active: boolean; type: string | null; reason: string | null; since: string | null };

export const NO_ISOLATION: Isolation = { active: false, type: null, reason: null, since: null };

/** Tipos de aislamiento de la maqueta, a confirmar con el servicio. */
export const ISOLATION_TYPES = ["Contacto", "Gotas", "Aéreo", "Contacto y gotas"] as const;

export type MoveKind = "Ingreso" | "Escalada" | "Descenso";

const rankOf = (levels: readonly CareLevel[], id: string) => levels.find((l) => l.id === id)?.rank ?? 99;

/** Pase a un nivel de mayor complejidad (rank menor) = escalada; a uno de menor complejidad = descenso. */
export function levelMoveKind(
  from: string | null | undefined,
  to: string,
  levels: readonly CareLevel[],
): MoveKind {
  if (!from) return "Ingreso";
  return rankOf(levels, to) < rankOf(levels, from) ? "Escalada" : "Descenso";
}

/** «UTI 1 · Terapia intermedia de alto requerimiento» (o solo el nombre si no hay descripción distinta). */
export function levelLabel(l: Pick<CareLevel, "name" | "description">): string {
  return l.description && l.description !== l.name ? `${l.name} · ${l.description}` : l.name;
}

/** Días en cada nivel según el recorrido, hasta hoy (internados) o hasta el egreso. */
export function levelDays(
  rec: { status: string; dischargeDate: string | null; levelHistory?: readonly LevelStep[] },
  asOf: string,
): Record<string, number> {
  const out: Record<string, number> = {};
  const hist = rec.levelHistory ?? [];
  const active = rec.status === "hospitalizado" || rec.status === "ingreso_incompleto";
  const end = active ? asOf : rec.dischargeDate || asOf;
  hist.forEach((h, i) => {
    const to = i + 1 < hist.length ? hist[i + 1]!.date : end;
    out[h.level] = (out[h.level] ?? 0) + diffDays(h.date, to);
  });
  return out;
}

/** «Aislamiento: contacto» o vacío si no está aislado. */
export function isolationText(iso: Isolation | null | undefined): string {
  if (!iso?.active) return "";
  return `Aislamiento${iso.type ? `: ${iso.type.toLowerCase()}` : ""}`;
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[\s_/-]/g, "");

/** Sectores de la versión anterior, para planillas viejas (Aislamiento no es un nivel: no se traduce). */
const LEGACY: Record<string, string> = { ucin: "UCI", intermedios: "UTI2", prealta: "CE" };

/** Nivel por código, nombre o sector viejo, sin importar mayúsculas, tildes ni espacios. */
export function normalizeLevel(text: string, levels: readonly Pick<CareLevel, "id" | "name">[]) {
  const t = fold(text);
  if (!t) return undefined;
  const direct = levels.find((l) => fold(l.id) === t || fold(l.name) === t);
  if (direct) return direct;
  const legacy = LEGACY[t];
  return legacy ? levels.find((l) => l.id === legacy) : undefined;
}
