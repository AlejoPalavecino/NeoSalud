"use client";

import { useRouter } from "next/navigation";
import { fmtDate } from "@/clinical-engine/format";
import { statsRange, statsSearch, type StatsQuery } from "@/server/stats/query";
import { Select } from "@/components/ui/select";

// Barra de filtros de Estadísticas (maqueta viewEstadisticas): cada cambio actualiza la URL y la
// página se vuelve a calcular en el servidor. Los filtros activos se muestran como chips para quitarlos.

type Key = "period" | "outcome" | "gaGroup" | "weightGroup" | "sector" | "isolation" | "sex" | "origin";

export function StatsFiltersBar({
  q,
  today,
  sectors,
  count,
  total,
}: {
  q: StatsQuery;
  today: string;
  sectors: { id: string; name: string }[];
  count: number;
  total: number;
}) {
  const router = useRouter();
  const go = (patch: Partial<StatsQuery>) =>
    router.push(`/estadisticas${statsSearch(q, patch)}`, { scroll: false });
  const range = statsRange(q, today);

  const labels: Record<Key, Record<string, string>> = {
    period: {
      "30": "Últimos 30 días",
      "90": "Últimos 90 días",
      custom: `Ingresos ${range.from ? fmtDate(range.from) : "…"} – ${range.to ? fmtDate(range.to) : "…"}`,
    },
    outcome: {
      internados: "Internados",
      desenlace: "Con desenlace",
      egresados: "Egresados vivos",
      fallecidos: "Fallecidos",
    },
    sex: { F: "Femenino", M: "Masculino" },
    origin: { Intramuros: "Intramuros", "Derivado de otra institución": "Derivados" },
    gaGroup: { "<28": "< 28 sem", "28-31": "28–31+6 sem", "32-36": "32–36+6 sem", ">=37": "≥ 37 sem" },
    weightGroup: {
      "<1000": "< 1.000 g",
      "<1500": "< 1.500 g",
      "1500-2499": "1.500–2.499 g",
      ">=2500": "≥ 2.500 g",
    },
    sector: Object.fromEntries(sectors.map((s) => [s.id, s.name])),
    isolation: { si: "En aislamiento", no: "Sin aislamiento" },
  };
  const active = (Object.keys(labels) as Key[]).filter((k) => q[k] !== "all");

  const sel = (id: string, key: Key, label: string, opts: [string, string][]) => (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <Select
        className="select"
        id={id}
        value={q[key]}
        onChange={(e) => go({ [key]: e.target.value } as Partial<StatsQuery>)}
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
    <section className="panel stats-filters" aria-label="Filtros">
      <div className="filter-bar">
        {sel("sf-period", "period", "Período de ingreso", [
          ["all", "Todo el registro"],
          ["30", "Últimos 30 días"],
          ["90", "Últimos 90 días"],
          ["custom", "Elegir fechas"],
        ])}
        {q.period === "custom" && (
          <>
            <div className="field">
              <label htmlFor="sf-from">Desde</label>
              <input
                className="input"
                type="date"
                id="sf-from"
                defaultValue={q.from}
                onBlur={(e) => e.target.value !== q.from && go({ from: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="sf-to">Hasta</label>
              <input
                className="input"
                type="date"
                id="sf-to"
                defaultValue={q.to}
                onBlur={(e) => e.target.value !== q.to && go({ to: e.target.value })}
              />
            </div>
          </>
        )}
        {sel("sf-outcome", "outcome", "Desenlace", [
          ["all", "Todos"],
          ["internados", "Internados"],
          ["desenlace", "Con desenlace"],
          ["egresados", "Egresados vivos"],
          ["fallecidos", "Fallecidos"],
        ])}
        {sel("sf-ga", "gaGroup", "Edad gestacional", [
          ["all", "Todas"],
          ["<28", "< 28 sem"],
          ["28-31", "28–31+6 sem"],
          ["32-36", "32–36+6 sem"],
          [">=37", "≥ 37 sem"],
        ])}
        {sel("sf-wt", "weightGroup", "Peso al nacer", [
          ["all", "Todos"],
          ["<1000", "< 1.000 g"],
          ["<1500", "< 1.500 g"],
          ["1500-2499", "1.500–2.499 g"],
          [">=2500", "≥ 2.500 g"],
        ])}
        {sel("sf-sector", "sector", "Nivel de cuidados actual", [
          ["all", "Todos"],
          ...sectors.map((s): [string, string] => [s.id, s.name]),
        ])}
        {sel("sf-iso", "isolation", "Aislamiento actual", [
          ["all", "Todos"],
          ["si", "En aislamiento"],
          ["no", "Sin aislamiento"],
        ])}
        {sel("sf-sex", "sex", "Sexo", [
          ["all", "Todos"],
          ["F", "Femenino"],
          ["M", "Masculino"],
        ])}
        {sel("sf-origin", "origin", "Procedencia", [
          ["all", "Todas"],
          ["Intramuros", "Intramuros"],
          ["Derivado de otra institución", "Derivados"],
        ])}
      </div>
      <div className="stats-cohort">
        <span>
          Cohorte: <strong className="num">{count}</strong> de {total} pacientes
        </span>
        {active.map((k) => {
          const text = labels[k][q[k]] ?? q[k];
          return (
            <button
              key={k}
              className="chip"
              type="button"
              aria-label={`Quitar filtro ${text}`}
              onClick={() => go({ [k]: "all" } as Partial<StatsQuery>)}
            >
              {text} <span aria-hidden="true">×</span>
            </button>
          );
        })}
        {active.length > 0 && (
          <button
            className="link-btn"
            type="button"
            onClick={() =>
              go({
                period: "all",
                outcome: "all",
                gaGroup: "all",
                weightGroup: "all",
                sector: "all",
                isolation: "all",
                sex: "all",
                origin: "all",
              })
            }
          >
            Quitar todos los filtros
          </button>
        )}
      </div>
    </section>
  );
}
