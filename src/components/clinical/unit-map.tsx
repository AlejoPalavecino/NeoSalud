"use client";

import Link from "next/link";
import { useState } from "react";
import { isolationText } from "@/clinical-engine/care-levels";
import type { UnitPatient } from "@/server/clinical/unit";
import { fold, gaWeight } from "./format";

const STEP_ROUTE = { ingreso: "ingreso", hosp: "internacion", egreso: "egreso" } as const;

// Mapa de cunas por nivel de cuidados con buscador (maqueta viewInicio, «Mapa de cunas por nivel de
// cuidados»). El aislamiento se marca en la cuna: no es un nivel.
export function UnitMap({
  sectors,
  active,
  canCreate,
}: {
  sectors: { id: string; name: string; description: string | null; capacity: number }[];
  active: UnitPatient[];
  canCreate: boolean;
}) {
  const [q, setQ] = useState("");
  const matches = (p: UnitPatient) =>
    !q ||
    fold(`${p.fullName} ${p.code} ${p.hc ?? ""} ${p.motherName ?? ""} ${p.motherDni ?? ""}`).includes(
      fold(q),
    );
  const cuna = (p: UnitPatient) => {
    const issue = p.issues[0];
    return (
      <Link
        key={p.code}
        className={`cuna ${issue ? `has-${issue.tone}` : ""} ${matches(p) ? "" : "is-dimmed"}`}
        href={`/pacientes/${p.code}/${STEP_ROUTE[p.step]}`}
      >
        <span className="cuna-name">{p.fullName}</span>
        <span className="cuna-facts">
          {gaWeight(p.gaWeeks, p.gaDays, p.birthWeight).replace(
            " · ",
            p.dayOfLife === null ? " · " : `, día ${p.dayOfLife} · `,
          )}
        </span>
        {p.isolation.active && <span className="cuna-iso">{isolationText(p.isolation)}</span>}
        {issue ? (
          <span className={`cuna-issue tone-${issue.tone}`}>{issue.text}</span>
        ) : (
          <span className="cuna-issue tone-ok">Al día</span>
        )}
      </Link>
    );
  };
  const unassigned = active.filter((p) => !p.sectorId);
  const isolated = active.filter((p) => p.isolation.active).length;
  return (
    <section className="panel" id="mapa">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">Mapa de cunas por nivel de cuidados</h2>
          <p className="panel-sub">
            Tocá una cuna para abrir al bebé, o una libre para ingresar a uno nuevo en ese nivel
            {isolated ? ` · ${isolated} en aislamiento` : ""}
          </p>
        </div>
        <input
          className="input unit-search"
          type="search"
          placeholder="Buscar por nombre, HC o DNI de la madre"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Buscar paciente"
        />
      </div>
      <div className="panel-body unit-map">
        {sectors.map((sec) => {
          const here = active.filter((p) => p.sectorId === sec.id);
          const free = Math.max(0, sec.capacity - here.length);
          return (
            <section className="sector" aria-labelledby={`sec-${sec.id}`} key={sec.id}>
              <h3 className="sector-title" id={`sec-${sec.id}`}>
                {sec.name}{" "}
                {sec.description && sec.description !== sec.name && (
                  <span className="sector-desc">{sec.description}</span>
                )}{" "}
                <span className="sector-count">
                  {here.length} de {sec.capacity}
                </span>
              </h3>
              <div className="cuna-grid">
                {here.map(cuna)}
                {Array.from({ length: free }, (_, i) =>
                  canCreate ? (
                    <Link
                      key={`free-${i}`}
                      className="cuna cuna-free"
                      href={`/ingresos?sector=${encodeURIComponent(sec.id)}#ingreso-rapido`}
                    >
                      Cuna libre<span>Ingresar aquí</span>
                    </Link>
                  ) : (
                    <div key={`free-${i}`} className="cuna cuna-free" aria-label="Cuna libre">
                      Cuna libre
                    </div>
                  ),
                )}
              </div>
            </section>
          );
        })}
        {unassigned.length > 0 && (
          <section className="sector">
            <h3 className="sector-title">Sin nivel de cuidados asignado</h3>
            <div className="cuna-grid">{unassigned.map(cuna)}</div>
          </section>
        )}
      </div>
    </section>
  );
}
