"use client";

import { useEffect, useRef, useState } from "react";
import {
  epicrisisMissingItems,
  epicrisisUnanswered,
  generateInternmentSummary,
} from "@/clinical-engine/drafts";
import { fmtDate } from "@/clinical-engine/format";
import type { ClinicalRecord } from "@/clinical-engine/record";
import { DISCHARGE_SECTIONS } from "@/clinical-schema";
import { SchemaSection } from "@/components/admission/schema-section";
import { DraftPanel, type DraftDoc } from "@/components/record/draft-panel";
import { RecordNotices, useRecordState } from "@/components/record/use-record-state";
import type { MetaData } from "@/server/clinical/record";
import { auditDischargeTemplateAction } from "@/app/(app)/pacientes/[code]/record-actions";

export type DischargeTemplate = { id: string; name: string; text: string; example: boolean };

const ACTIVE = new Set(["hospitalizado", "ingreso_incompleto"]);

/**
 * Resumen de internación sin alta (docs/12 PED-19): fecha de corte (hoy por defecto, desde el ingreso),
 * vista previa armada con el motor y descarga en PDF o Word. La descarga queda en la auditoría y no
 * cambia el estado del paciente ni la epicrisis.
 */
function InternmentSummary({ code, rec, today }: { code: string; rec: ClinicalRecord; today: string }) {
  const from = (rec.values.admitDate as string) || (rec.values.birthDate as string) || "";
  const [cut, setCut] = useState(today);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(cut) && cut <= today && (!from || cut >= from);
  const href = (formato: "pdf" | "docx") =>
    `/api/pacientes/${encodeURIComponent(code)}/resumen?corte=${cut}&formato=${formato}`;
  return (
    <section className="panel" aria-labelledby="summary-title">
      <div className="panel-head">
        <div>
          <h2 className="panel-title" id="summary-title">
            Resumen de internación
          </h2>
          <p className="panel-sub">
            Para un paciente internado: el armado de la epicrisis a una fecha de corte, sin condición al
            egreso ni indicaciones al alta. No cambia el estado ni la epicrisis; la descarga queda en la
            auditoría.
          </p>
        </div>
      </div>
      <div className="panel-body">
        <div className="field" style={{ maxWidth: 240 }}>
          <label className="field-label" htmlFor="summary-cut">
            Fecha de corte
          </label>
          <input
            className="input"
            type="date"
            id="summary-cut"
            value={cut}
            min={from || undefined}
            max={today}
            aria-invalid={!valid}
            aria-describedby="summary-cut-hint"
            onChange={(e) => setCut(e.target.value)}
          />
          <p className="field-hint" id="summary-cut-hint">
            {valid
              ? `Hoy por defecto. Solo cuentan los registros hasta el ${fmtDate(cut)}.`
              : "La fecha de corte va desde el ingreso hasta hoy."}
          </p>
        </div>
        <div className="page-actions" style={{ margin: "8px 0 12px" }}>
          {valid ? (
            <>
              <a className="btn btn-primary btn-sm" href={href("pdf")} target="_blank" rel="noopener">
                Descargar resumen (PDF)
              </a>
              <a className="btn btn-secondary btn-sm" href={href("docx")}>
                Descargar resumen (Word)
              </a>
            </>
          ) : null}
        </div>
        {valid && (
          <details>
            <summary>Vista previa</summary>
            <pre className="summary-preview">{generateInternmentSummary(rec, cut, today)}</pre>
          </details>
        )}
      </div>
    </section>
  );
}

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
  dischargeTemplate = null,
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
  dischargeTemplate?: DischargeTemplate | null;
}) {
  const { values, raw, ctx, rec, notice, setNotice, onChange, flush, saveMeta, statusPill, status } =
    useRecordState({
      code,
      base,
      versions,
      meta: initialMeta,
    });
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [confirmTpl, setConfirmTpl] = useState(false);
  const signed = current?.status === "validated";
  // PED-18: «Usar plantilla» copia el texto a las indicaciones al alta, que siguen siendo editables. La
  // epicrisis toma el texto al generarse: editar la plantilla no toca documentos. No se ofrece con
  // «Fallecido» (las indicaciones de ese caso no son de alta).
  const showTpl = !!dischargeTemplate && canEdit && !signed && values.condition !== "Fallecido";
  // La auditoría va después del guardado de la sección (y el servidor verifica que lo guardado sea la
  // plantilla): si el guardado falla, no queda «aplicada».
  const auditTpl = useRef(false);
  const tplState = status["d-indicaciones"];
  useEffect(() => {
    if (!auditTpl.current || !dischargeTemplate) return;
    if (tplState === "saved") {
      auditTpl.current = false;
      void auditDischargeTemplateAction(code, dischargeTemplate.id);
    } else if (tplState === "error") auditTpl.current = false;
  }, [tplState, code, dischargeTemplate]);
  const applyTemplate = () => {
    if (!dischargeTemplate) return;
    setConfirmTpl(false);
    onChange("indications", dischargeTemplate.text, { immediate: true });
    auditTpl.current = true;
  };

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
          after={
            s.id === "d-indicaciones" && showTpl ? (
              <div className="tpl-use-bar" data-panel="discharge-tpl">
                {confirmTpl ? (
                  <>
                    <span role="alert">
                      Las indicaciones al alta ya tienen texto. La plantilla lo reemplaza por completo.
                    </span>
                    <span className="page-actions">
                      <button
                        className="btn btn-secondary btn-sm"
                        type="button"
                        onClick={() => setConfirmTpl(false)}
                      >
                        Cancelar
                      </button>
                      <button className="btn btn-primary btn-sm" type="button" onClick={applyTemplate}>
                        Reemplazar
                      </button>
                    </span>
                  </>
                ) : (
                  <>
                    <span>
                      Plantilla «{dischargeTemplate!.name}»
                      {dischargeTemplate!.example && (
                        <span className="badge-confirm">ejemplo · A confirmar</span>
                      )}
                      : completa las indicaciones al alta; después se pueden editar.
                    </span>
                    <button
                      className="btn btn-secondary btn-sm"
                      type="button"
                      onClick={() =>
                        String(values.indications ?? "").trim() ? setConfirmTpl(true) : applyTemplate()
                      }
                    >
                      Usar plantilla
                    </button>
                  </>
                )}
              </div>
            ) : undefined
          }
        />
      ))}

      {ACTIVE.has(String(base.status)) && <InternmentSummary code={code} rec={rec} today={today} />}

      <DraftPanel
        kind="epicrisis"
        code={code}
        fullName={fullName}
        rec={rec}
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
