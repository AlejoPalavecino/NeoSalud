import { CARDS, type CardCode, type IndicatorFilters, type PeriodKind } from "@/clinical-engine/indicators";

// Filtros del Tablero en la URL (docs/17 PED-66). Sin dependencias del servidor: lo usa también la barra
// de filtros en el navegador.

export const PERIOD_OPTIONS = [
  ["month", "Mes"],
  ["ytd", "Acumulado del año"],
  ["r12", "Últimos 12 meses"],
] as const satisfies readonly (readonly [PeriodKind, string])[];

export const ORIGIN_OPTIONS = [
  ["all", "Nacidos acá y afuera"],
  ["in", "Nacidos acá (inborn)"],
  ["out", "Nacidos afuera (outborn)"],
] as const satisfies readonly (readonly [NonNullable<IndicatorFilters["origin"]>, string])[];

export const GA_OPTIONS = [
  ["all", "Todas las EG"],
  ["<28", "Menos de 28 semanas"],
  ["<32", "Menos de 32 semanas"],
  ["<37", "Menos de 37 semanas"],
  [">=37", "37 semanas o más"],
] as const satisfies readonly (readonly [NonNullable<IndicatorFilters["ga"]>, string])[];

export const WEIGHT_OPTIONS = [
  ["all", "Todos los pesos"],
  ["<1000", "Menos de 1.000 g"],
  ["<1500", "Menos de 1.500 g"],
  ["<2500", "Menos de 2.500 g"],
  [">=2500", "2.500 g o más"],
] as const satisfies readonly (readonly [NonNullable<IndicatorFilters["weight"]>, string])[];

export type DashboardQuery = Required<IndicatorFilters> & { kind: PeriodKind; ym: string; card: CardCode };

const pick = <T extends string>(v: unknown, allowed: readonly (readonly [T, ...unknown[]])[]): T =>
  allowed.find(([id]) => id === v)?.[0] ?? allowed[0]![0];

/** Lee los filtros de la URL; lo desconocido vuelve al valor por defecto (el mes en curso). */
export function parseDashboardQuery(
  sp: Record<string, string | string[] | undefined>,
  months: readonly string[],
): DashboardQuery {
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : sp[k]);
  const ym = one("mes");
  return {
    kind: pick(one("periodo"), PERIOD_OPTIONS),
    ym: ym && months.includes(ym) ? ym : months[0]!,
    origin: pick(one("origen"), ORIGIN_OPTIONS),
    ga: pick(one("eg"), GA_OPTIONS),
    weight: pick(one("peso"), WEIGHT_OPTIONS),
    card: pick(one("ver"), CARDS),
  };
}

/** Parámetros de la URL para los filtros (sin los valores por defecto). */
export function dashboardSearch(
  q: DashboardQuery,
  currentMonth: string,
  patch: Partial<DashboardQuery> = {},
) {
  const n = { ...q, ...patch };
  const p = new URLSearchParams();
  if (n.kind !== "month") p.set("periodo", n.kind);
  if (n.ym !== currentMonth) p.set("mes", n.ym);
  if (n.origin !== "all") p.set("origen", n.origin);
  if (n.ga !== "all") p.set("eg", n.ga);
  if (n.weight !== "all") p.set("peso", n.weight);
  if (n.card !== CARDS[0][0]) p.set("ver", n.card);
  const s = p.toString();
  return s ? `?${s}` : "";
}
