"use client";

import Link from "next/link";
import type { ClinicalRecord } from "@/clinical-engine/record";
import { isolationText, levelDays, type CareLevel } from "@/clinical-engine/care-levels";
import { hospitalizationSummary } from "@/clinical-engine/summary";
import { LevelTrail } from "@/components/clinical/level-trail";

// Resumen de la internación (maqueta heSummaryHtml): alertas y una tarjeta por sistema.
export function HospitalizationSummary({
  rec,
  asOf,
  code,
  onTab,
  epicrisisSigned,
  levels,
}: {
  levels: readonly CareLevel[];
  rec: ClinicalRecord;
  asOf: string;
  code: string;
  onTab: (id: string) => void;
  epicrisisSigned: boolean;
}) {
  const { cards, alerts } = hospitalizationSummary(rec, asOf, { validated: epicrisisSigned });
  const egreso = `/pacientes/${encodeURIComponent(code)}/egreso`;
  return (
    <>
      {alerts.length > 0 && (
        <div className="he-alerts">
          {alerts.map((a) =>
            a.tab === "epicrisis" ? (
              <Link key={a.text} className="he-alert" href={egreso}>
                {a.text} <span aria-hidden="true">→</span>
              </Link>
            ) : (
              <button key={a.text} className="he-alert" type="button" onClick={() => onTab(a.tab)}>
                {a.text} <span aria-hidden="true">→</span>
              </button>
            ),
          )}
        </div>
      )}
      <CareSummary rec={rec} asOf={asOf} levels={levels} />
      <div className="he-cards">
        {cards.map((c) => {
          const body = (
            <>
              <span className="he-card-head">
                <strong>{c.label}</strong>
                <span className={`status-pill status-${c.state.tone}`}>{c.state.text}</span>
              </span>
              {c.state.text !== "No aplica" && (
                <span className="he-card-facts">
                  {c.facts.map((f) => (
                    <span key={f}>{f}</span>
                  ))}
                </span>
              )}
            </>
          );
          const cls = `he-card${c.state.text === "No aplica" ? " is-na" : ""}`;
          return c.tab === "epicrisis" ? (
            <Link key={c.tab} className={cls} href={egreso}>
              {body}
            </Link>
          ) : (
            <button key={c.tab} className={cls} type="button" onClick={() => onTab(c.tab)}>
              {body}
            </button>
          );
        })}
      </div>
    </>
  );
}

// Niveles de cuidado: días en cada nivel, aislamiento y recorrido (maqueta heSummaryHtml, careHtml).
function CareSummary({
  rec,
  asOf,
  levels,
}: {
  rec: ClinicalRecord;
  asOf: string;
  levels: readonly CareLevel[];
}) {
  const days = levelDays(rec, asOf);
  const iso = rec.isolation;
  return (
    <section className="care-summary" aria-label="Niveles de cuidado">
      <div className="care-summary-head">
        <strong>Niveles de cuidado</strong>
        <span className="field-hint">
          {levels
            .filter((l) => days[l.id])
            .map((l) => `${l.name} ${days[l.id]} d`)
            .join(" · ") || "Sin recorrido"}
        </span>
        {iso?.active && (
          <span className="iso-badge">
            {isolationText(iso)}
            {iso.reason ? ` · ${iso.reason}` : ""}
          </span>
        )}
      </div>
      <LevelTrail history={rec.levelHistory ?? []} levels={levels} />
    </section>
  );
}
