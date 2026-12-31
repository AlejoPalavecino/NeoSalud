"use client";

import { useRouter } from "next/navigation";
import { Select } from "@/components/ui/select";
import {
  dashboardSearch,
  GA_OPTIONS,
  ORIGIN_OPTIONS,
  PERIOD_OPTIONS,
  WEIGHT_OPTIONS,
  type DashboardQuery,
} from "@/server/stats/dashboard-query";
import { monthName } from "./text";

// Barra de filtros del Tablero: cada cambio actualiza la URL y la página se recalcula en el servidor.
export function DashboardFilters({
  q,
  months,
  children,
}: {
  q: DashboardQuery;
  months: string[];
  children: React.ReactNode;
}) {
  const router = useRouter();
  const go = (patch: Partial<DashboardQuery>) =>
    router.push(`/tablero${dashboardSearch(q, months[0]!, patch)}`, { scroll: false });
  const sel = (key: keyof DashboardQuery, label: string, opts: readonly (readonly [string, string])[]) => (
    <div className="field">
      <label htmlFor={`db-${key}`}>{label}</label>
      <Select
        className="select"
        id={`db-${key}`}
        value={q[key]}
        onChange={(e) => go({ [key]: e.target.value } as Partial<DashboardQuery>)}
      >
        {opts.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </Select>
    </div>
  );
  return (
    <section className="panel" aria-label="Filtros">
      <div className="panel-body db-filters">
        {sel("kind", "Período", PERIOD_OPTIONS)}
        {sel(
          "ym",
          q.kind === "month" ? "Mes" : "Hasta",
          months.map((m) => [m, monthName(m)] as const),
        )}
        {sel("origin", "Lugar de nacimiento", ORIGIN_OPTIONS)}
        {sel("ga", "Edad gestacional", GA_OPTIONS)}
        {sel("weight", "Peso al nacer", WEIGHT_OPTIONS)}
        {children}
      </div>
    </section>
  );
}
