"use client";

import Link from "next/link";
import { useState } from "react";
import { fold, gaWeight, StatusPill } from "@/components/clinical/format";

export type HospitalizationListItem = {
  code: string;
  fullName: string;
  hc: string | null;
  gaWeeks: unknown;
  gaDays: unknown;
  birthWeight: unknown;
  status: string;
  active: boolean;
  dayOfLife: number | null;
  pending: number;
};

export type ListFilter = "activos" | "egresados" | "todos";

// Lista de «Hospitalización y epicrisis» (maqueta viewHE: buscador, internados / egresados / todos,
// preguntas sin responder por paciente).
export function HospitalizationList({
  items,
  selected,
  initialFilter,
  canCreate,
}: {
  items: HospitalizationListItem[];
  selected: string | null;
  initialFilter: ListFilter;
  canCreate: boolean;
}) {
  const [filter, setFilter] = useState<ListFilter>(initialFilter);
  const [q, setQ] = useState("");
  const counts = {
    activos: items.filter((x) => x.active).length,
    egresados: items.filter((x) => !x.active).length,
    todos: items.length,
  };
  const fq = fold(q);
  const list = items
    .filter((x) => filter === "todos" || (filter === "activos" ? x.active : !x.active))
    .filter((x) => !fq || fold(`${x.fullName} ${x.hc ?? ""} ${x.code}`).includes(fq));
  return (
    <aside className="he-list" aria-label="Pacientes">
      <div className="he-list-head">
        <input
          className="input"
          type="search"
          placeholder="Buscar por nombre o HC"
          aria-label="Buscar paciente"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="seg" role="group" aria-label="Filtrar pacientes">
          {(
            [
              ["activos", "Internados"],
              ["egresados", "Egresados"],
              ["todos", "Todos"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              className={`seg-btn${filter === id ? " is-on" : ""}`}
              type="button"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
            >
              <span>{label}</span>
              <span className="seg-count num">{counts[id]}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="he-items">
        {list.length ? (
          list.map((x) => (
            <Link
              key={x.code}
              className={`he-item${x.code === selected ? " is-on" : ""}`}
              href={`/hospitalizacion?p=${encodeURIComponent(x.code)}&f=${filter}`}
              aria-current={x.code === selected ? "true" : undefined}
            >
              <span className="he-item-name">{x.fullName}</span>
              <span className="he-item-meta">
                {gaWeight(x.gaWeeks, x.gaDays, x.birthWeight)}
                {x.active && x.dayOfLife !== null ? ` · día ${x.dayOfLife}` : ""}
              </span>
              <span className="he-item-foot">
                <StatusPill status={x.status} />
                {x.pending > 0 && <span className="he-pend">{x.pending} sin responder</span>}
              </span>
            </Link>
          ))
        ) : (
          <p className="empty-state">Ningún paciente coincide.</p>
        )}
      </div>
      {canCreate && (
        <Link className="btn btn-secondary he-new" href="/ingresos">
          Nuevo ingreso rápido
        </Link>
      )}
    </aside>
  );
}
