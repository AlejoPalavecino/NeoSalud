import { addDays } from "@/clinical-engine/format";

// Período del libro de recepciones (docs/17 PED-65), en la URL. Lo usa también el navegador.

export const RECEPTION_PERIODS = [
  ["30", "Últimos 30 días"],
  ["90", "Últimos 90 días"],
  ["all", "Todas las cargadas"],
] as const;
export type ReceptionPeriod = (typeof RECEPTION_PERIODS)[number][0];

export const parseReceptionPeriod = (v: unknown): ReceptionPeriod =>
  RECEPTION_PERIODS.find(([id]) => id === v)?.[0] ?? "30";

/** Primera fecha del período; vacío = desde siempre. */
export const receptionsSince = (period: ReceptionPeriod, today: string): string =>
  period === "all" ? "" : addDays(today, -Number(period));
