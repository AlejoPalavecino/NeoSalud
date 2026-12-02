"use client";

import { useState } from "react";
import { epicrisisMissingItems, epicrisisUnanswered } from "@/clinical-engine/drafts";
import type { ClinicalRecord } from "@/clinical-engine/record";
import { DISCHARGE_SECTIONS } from "@/clinical-schema";
import { SchemaSection } from "@/components/admission/schema-section";
import { DraftPanel, type DraftDoc } from "@/components/record/draft-panel";
import { RecordNotices, useRecordState } from "@/components/record/use-record-state";
import type { MetaData } from "@/server/clinical/record";

// Egreso y epicrisis (maqueta viewEpicrisis): condición de egreso, pesquisas, vacunas e indicaciones
// con guardado automático, y la epicrisis generada desde la internación. Al firmarla se cierra la
// internación (Egresado o Fallecido).

/** Lleva al campo sin responder (maqueta data-goto-field). */
function gotoField(key: string) {
  const el = document.getElementById(`fx-${key}`);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.focus({ preventScroll: true });
}

export function DischargeForm({
  code,
  fullName,
  base,
  versions,
  meta: initialMeta,
  today,
  canEdit,
  canSign,
  current,
  history,
}: {
  code: string;
  fullName: string;
  base: ClinicalRecord;
  versions: Record<string, number>;
  meta: MetaData;
  today: string;
  canEdit: boolean;
  canSign: boolean;
  current: DraftDoc | null;
  history: DraftDoc[];
}) {
  const { values, raw, meta, ctx, rec, notice, setNotice, onChange, flush, saveMeta, statusPill } =
    useRecordState({ code, base, versions, meta: initialMeta });
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const checks = (text: string) => {
    const missing = epicrisisMissingItems(rec, text);
    const pending = epicrisisUnanswered(rec);
    if (!missing.length && !pending.length) return null;
    return (
      <div className="banner banner-warn epi-check" role="note">
        <div>
          {missing.length > 0 && (
            <p>
              <strong>Para poder firmar falta:</strong> {missing.join(" · ")}.
            </p>
          )}
          {pending.length > 0 && (
            <>
              <p>
                <strong>Sin responder</strong> (no impiden firmar, pero quedan como deuda de registro):
              </p>
              <ul className="goto-list">
                {pending.map((f) => (
                  <li key={f.key}>
                    <button className="link-btn" type="button" onClick={() => gotoField(f.key)}>
                      {f.label}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="page-header">
        <div>
          <p className="step-lead">
            Completá la condición de egreso y generá la epicrisis: se arma sola con lo cargado en la
            internación. Al firmarla se cierra la internación.
          </p>
        </div>
      </div>

      <RecordNotices notice={notice} onClose={() => setNotice(null)} canEdit={canEdit} />

      {DISCHARGE_SECTIONS.map((s) => (
        <SchemaSection
          key={s.id}
          section={s}
          values={values}
          raw={raw}
          ctx={ctx}
          disabled={!canEdit}
          open={!collapsed[s.id]}
          onToggle={(open) => setCollapsed((c) => ({ ...c, [s.id]: !open }))}
          onChange={onChange}
          catalogFor={() => undefined}
          status={statusPill(s.id)}
        />
      ))}

      <DraftPanel
        kind="epicrisis"
        code={code}
        fullName={fullName}
        rec={rec}
        meta={meta}
        today={today}
        current={current}
        history={history}
        canEdit={canEdit}
        canSign={canSign}
        saveMeta={saveMeta}
        flush={flush}
        checks={checks}
      />
    </>
  );
}
