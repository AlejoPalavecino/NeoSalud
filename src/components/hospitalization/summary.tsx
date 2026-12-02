"use client";

import Link from "next/link";
import type { ClinicalRecord } from "@/clinical-engine/record";
import { hospitalizationSummary } from "@/clinical-engine/summary";

// Resumen de la internación (maqueta heSummaryHtml): alertas y una tarjeta por sistema.
export function HospitalizationSummary({
  rec,
  asOf,
  code,
  onTab,
}: {
  rec: ClinicalRecord;
  asOf: string;
  code: string;
  onTab: (id: string) => void;
}) {
  // La epicrisis se firma en la etapa 5; hasta entonces figura como sin firmar.
  const { cards, alerts } = hospitalizationSummary(rec, asOf, null);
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
