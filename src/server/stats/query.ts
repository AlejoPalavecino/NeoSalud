import type { StatsFilters } from "@/clinical-engine/statistics";

// Filtros de Estadísticas en la URL (maqueta ui.statsFilters y statsRange). Sin dependencias del
// servidor: lo usa también la barra de filtros en el navegador.

export const STATS_TABS = [
  ["resumen", "Resumen"],
  ["poblacion", "Población"],
  ["respiratorio", "Respiratorio"],
  ["infecciones", "Infecciones"],
  ["nutricion", "Nutrición"],
  ["por-eg", "Morbilidad por EG"],
  ["pacientes", "Pacientes"],
] as const;
export type StatsTab = (typeof STATS_TABS)[number][0];

export type StatsQuery = {
  period: "all" | "30" | "90" | "custom";
  from: string;
  to: string;
  outcome: NonNullable<StatsFilters["outcome"]>;
  gaGroup: NonNullable<StatsFilters["gaGroup"]>;
  weightGroup: NonNullable<StatsFilters["weightGroup"]>;
  sector: string;
  isolation: NonNullable<StatsFilters["isolation"]>;
  sex: "all" | "F" | "M";
  origin: string;
  tab: StatsTab;
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;

/** Lee los filtros de la URL; lo desconocido vuelve al valor por defecto. */
export function parseStatsQuery(
  sp: Record<string, string | string[] | undefined>,
  sectorIds: readonly string[],
): StatsQuery {
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]);
  const date = (k: string) => {
    const v = one(k);
    return typeof v === "string" && ISO.test(v) ? v : "";
  };
  return {
    period: pick(one("period"), ["all", "30", "90", "custom"], "all"),
    from: date("from"),
    to: date("to"),
    outcome: pick(one("outcome"), ["all", "internados", "desenlace", "egresados", "fallecidos"], "all"),
    gaGroup: pick(one("ga"), ["all", "<28", "28-31", "32-36", ">=37"], "all"),
    weightGroup: pick(one("wt"), ["all", "<1000", "<1500", "1500-2499", ">=2500"], "all"),
    sector: pick(one("sector"), ["all", ...sectorIds], "all"),
    isolation: pick(one("iso"), ["all", "si", "no"], "all"),
    sex: pick(one("sex"), ["all", "F", "M"], "all"),
    origin: pick(one("origin"), ["all", "Intramuros", "Derivado de otra institución"], "all"),
    tab: pick(
      one("tab"),
      STATS_TABS.map(([id]) => id),
      "resumen",
    ),
  };
}

/** Período por fecha de ingreso (maqueta statsRange): últimos 30 o 90 días hasta hoy, o elegido. */
export function statsRange(q: Pick<StatsQuery, "period" | "from" | "to">, today: string) {
  if (q.period === "custom") return { from: q.from, to: q.to };
  if (q.period === "30" || q.period === "90") {
    const d = new Date(Date.parse(today) - Number(q.period) * 86_400_000).toISOString().slice(0, 10);
    return { from: d, to: today };
  }
  return { from: "", to: "" };
}

export function statsFilters(q: StatsQuery, today: string): StatsFilters {
  const r = statsRange(q, today);
  return {
    from: r.from || undefined,
    to: r.to || undefined,
    outcome: q.outcome,
    gaGroup: q.gaGroup,
    weightGroup: q.weightGroup,
    sector: q.sector,
    isolation: q.isolation,
    sex: q.sex,
    origin: q.origin,
  };
}

/** Parámetros de la URL para los filtros (sin los valores por defecto). */
export function statsSearch(q: StatsQuery, patch: Partial<StatsQuery> = {}): string {
  const n = { ...q, ...patch };
  const p = new URLSearchParams();
  if (n.period !== "all") p.set("period", n.period);
  if (n.period === "custom" && n.from) p.set("from", n.from);
  if (n.period === "custom" && n.to) p.set("to", n.to);
  if (n.outcome !== "all") p.set("outcome", n.outcome);
  if (n.gaGroup !== "all") p.set("ga", n.gaGroup);
  if (n.weightGroup !== "all") p.set("wt", n.weightGroup);
  if (n.sector !== "all") p.set("sector", n.sector);
  if (n.isolation !== "all") p.set("iso", n.isolation);
  if (n.sex !== "all") p.set("sex", n.sex);
  if (n.origin !== "all") p.set("origin", n.origin);
  if (n.tab !== "resumen") p.set("tab", n.tab);
  const s = p.toString();
  return s ? `?${s}` : "";
}
