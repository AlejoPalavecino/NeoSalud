"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { admissionSnapshot, computeDraftDiff, PLACEHOLDER, type Snapshot } from "@/clinical-engine/drafts";
import type { ClinicalRecord } from "@/clinical-engine/record";
import {
  amendAdmissionAction,
  generateDraftAction,
  saveDraftAction,
  validateAdmissionAction,
} from "@/app/(app)/pacientes/[code]/ingreso/actions";
import type { MetaData } from "@/server/clinical/record";

// Borrador de ingreso y firma médica (maqueta viewIngreso: «Generador determinístico de borrador…»).

export type DraftDoc = {
  id: string;
  status: "draft" | "validated" | "amended";
  body: string;
  version: number;
  snapshot: Snapshot | null;
  validatedAt: string | null;
  validatedBy: { fullName: string; license: string | null } | null;
  contentSha256: string | null;
  amendReason: string | null;
};

const fmt = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("es-AR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "America/Argentina/Buenos_Aires",
      })
        .format(new Date(iso))
        .replace(",", "")
    : "";

function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="draft-modal-title">
        <div className="modal-head">
          <h2 id="draft-modal-title">{title}</h2>
          <button className="icon-btn" type="button" aria-label="Cerrar ventana" onClick={onClose}>
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function DraftPanel({
  code,
  fullName,
  rec,
  meta,
  current,
  history,
  templates,
  canEdit,
  canSign,
  saveMeta,
  flush,
}: {
  code: string;
  fullName: string;
  rec: ClinicalRecord;
  meta: MetaData;
  current: DraftDoc | null;
  history: DraftDoc[];
  templates: { id: string; name: string; example: boolean }[];
  canEdit: boolean;
  canSign: boolean;
  saveMeta: (patch: Partial<MetaData>) => Promise<unknown>;
  /** Guarda lo pendiente de la ficha antes de generar o firmar. */
  flush: () => Promise<void>;
}) {
  const router = useRouter();
  const signed = current?.status === "validated";
  const [text, setText] = useState(current?.body ?? "");
  const [busy, setBusy] = useState<null | "generate" | "sign" | "amend">(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState<"idle" | "pending" | "saved">("idle");
  const [modal, setModal] = useState<null | "sign" | "amend">(null);
  const version = useRef(current?.version ?? 0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Al regenerar o firmar, el servidor manda un documento nuevo: se muestra ese.
  const [lastDocKey, setLastDocKey] = useState(`${current?.id}:${current?.version}:${current?.status}`);
  const docKey = `${current?.id}:${current?.version}:${current?.status}`;
  if (docKey !== lastDocKey) {
    setLastDocKey(docKey);
    setText(current?.body ?? "");
  }
  useEffect(() => {
    version.current = current?.version ?? 0;
  }, [current?.version]);

  const diffs = current ? computeDraftDiff(current.snapshot, admissionSnapshot(rec)) : [];
  const hasPlaceholders = text.includes(PLACEHOLDER);
  const editable = canEdit && !signed && Boolean(current);

  const onText = (t: string) => {
    setText(t);
    setSaving("pending");
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      if (!current) return;
      const r = await saveDraftAction(code, current.id, t, version.current);
      if (r.ok) {
        version.current = r.version ?? version.current + 1;
        setSaving("saved");
      } else setError(r.error);
    }, 900);
  };

  const generate = async () => {
    setBusy("generate");
    setError(null);
    clearTimeout(timer.current);
    await flush();
    const r = await generateDraftAction(code);
    setBusy(null);
    if (!r.ok) return setError(r.error);
    setMessage(
      current ? "Borrador regenerado: se conservó lo que completaste a mano." : "Borrador generado.",
    );
    router.refresh();
  };

  return (
    <section className="panel" id="borrador">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">Generador determinístico de borrador de ingreso y firma médica</h2>
          <p className="panel-sub">
            Nunca inventa normalidad; conserva ediciones humanas y avisa si cambiás datos estructurados
            después de generar
          </p>
        </div>
        <div className="page-actions">
          {canEdit && !signed && (
            <button className="btn btn-secondary" type="button" onClick={generate} disabled={busy !== null}>
              {busy === "generate" ? "Generando..." : current ? "Regenerar borrador" : "Generar borrador"}
            </button>
          )}
          {current && (
            <a
              className="btn btn-secondary"
              href={`/api/documentos/${current.id}/pdf`}
              target="_blank"
              rel="noopener"
            >
              Vista impresión (PDF)
            </a>
          )}
          {signed ? (
            canSign ? (
              <button className="btn btn-primary" type="button" onClick={() => setModal("amend")}>
                Crear enmienda
              </button>
            ) : (
              <span className="status-pill status-na">Firmado · solo lectura</span>
            )
          ) : (
            <button
              className="btn btn-primary"
              type="button"
              disabled={!canSign || !current || busy !== null}
              onClick={() => {
                setError(null);
                setModal("sign");
              }}
            >
              Validar ingreso
            </button>
          )}
        </div>
      </div>
      <div className="panel-body">
        {error && (
          <div className="banner banner-danger" role="alert">
            <div>{error}</div>
          </div>
        )}
        {message && (
          <div className="banner banner-ok" role="status">
            <div>{message}</div>
          </div>
        )}
        {diffs.length > 0 && (
          <div className="banner banner-warn" role="alert">
            <div>
              <strong>
                {signed
                  ? "El ingreso firmado no refleja los datos actuales de la ficha."
                  : "Borrador desfasado respecto a los datos de la ficha."}
              </strong>{" "}
              Cambió: {diffs.map((d) => `${d.label} (${d.prev} → ${d.curr})`).join(" · ")}.{" "}
              {signed &&
                "El documento firmado no se modifica: creá una enmienda para incorporar los cambios."}
            </div>
            {canEdit && !signed && (
              <button
                className="btn btn-secondary btn-sm"
                type="button"
                onClick={generate}
                disabled={busy !== null}
              >
                Regenerar borrador
              </button>
            )}
          </div>
        )}
        {!canSign && (
          <div className="banner banner-info">
            Tu rol puede cargar datos y borradores, pero la firma del ingreso está reservada a Medicina /
            Jefatura.
          </div>
        )}
        {signed && current && (
          <div className="banner banner-ok">
            <div>
              Ingreso validado por <strong>{current.validatedBy?.fullName}</strong>
              {current.validatedBy?.license ? ` (${current.validatedBy.license})` : ""} el{" "}
              <span className="mono">{fmt(current.validatedAt)}</span>. Documento de solo lectura.{" "}
              <span className="field-hint mono">SHA-256 {current.contentSha256?.slice(0, 16)}…</span>
            </div>
          </div>
        )}
        {current?.amendReason && !signed && (
          <div className="banner banner-info">
            <div>
              Enmienda en curso. Motivo: <strong>{current.amendReason}</strong>. Requiere una nueva validación
              médica.
            </div>
          </div>
        )}

        <div className="field profile-field">
          <label htmlFor="ind-profile">Perfil de indicaciones</label>
          <select
            className="select"
            id="ind-profile"
            disabled={!canEdit || signed}
            value={meta.indicationProfile ?? ""}
            onChange={(e) => void saveMeta({ indicationProfile: e.target.value || null })}
          >
            <option value="">Sin plantilla (indicaciones generales)</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.example ? " · ejemplo" : ""}
              </option>
            ))}
          </select>
          <span className="field-hint">
            Carga la sección 6 del borrador con la plantilla (editable) al generarlo. Las plantillas se
            administran en Configuración.
          </span>
        </div>

        {history.length > 0 && (
          <div className="banner banner-info">
            <div>
              <strong>Versiones firmadas anteriores ({history.length}).</strong>
              {history.map((v, i) => (
                <div key={v.id} style={{ marginTop: 6 }}>
                  <span className="mono">v{i + 1}</span> · firmada por {v.validatedBy?.fullName ?? "—"} el{" "}
                  <span className="mono">{fmt(v.validatedAt)}</span>{" "}
                  <a
                    className="btn btn-ghost btn-sm"
                    href={`/api/documentos/${v.id}/pdf`}
                    target="_blank"
                    rel="noopener"
                  >
                    Ver
                  </a>
                </div>
              ))}
            </div>
          </div>
        )}

        {hasPlaceholders && !signed && (
          <div className="banner banner-warn">
            <div>
              Quedan campos pendientes (<span className="mono">_____</span>) en el examen físico. Completalos
              antes de validar el ingreso.
            </div>
          </div>
        )}

        <div className="draft-sheet">
          <div className="draft-sheet-head">
            <strong>
              Documento de ingreso · {fullName} ({code})
            </strong>
            <span>
              {signed
                ? "Firmado"
                : saving === "pending"
                  ? "Sin guardar…"
                  : saving === "saved"
                    ? "Guardado"
                    : "Borrador editable"}
            </span>
          </div>
          <textarea
            className="draft-textarea"
            aria-label="Texto del documento de ingreso"
            placeholder="Hacé clic en «Generar borrador» para construir el ingreso a partir de los datos estructurados..."
            value={text}
            readOnly={!editable}
            onChange={(e) => onText(e.target.value)}
          />
          <div className="draft-sheet-foot">
            <span>
              {signed
                ? "Documento firmado: cualquier cambio requiere una enmienda con motivo."
                : "El texto editado se guarda solo."}
            </span>
            <span>Validación humana obligatoria (sin IA).</span>
          </div>
        </div>
      </div>

      {modal === "sign" && (
        <Modal title={`Validar ingreso · ${fullName}`} onClose={() => setModal(null)}>
          <form
            // onSubmit (no «action»): así un intento fallido no borra la contraseña escrita.
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              setBusy("sign");
              await flush();
              setError(null);
              const r = await validateAdmissionAction(
                code,
                String(f.get("password") ?? ""),
                String(f.get("totp") ?? ""),
              );
              setBusy(null);
              if (!r.ok) return setError(r.error);
              setModal(null);
              setMessage("Ingreso validado y firmado.");
              router.refresh();
            }}
          >
            <div className="modal-body">
              <p className="field-hint" style={{ marginBottom: 12 }}>
                La firma queda registrada con tu nombre, matrícula, fecha y hora y una huella (SHA-256) del
                texto. Confirmá tu identidad.
              </p>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="sign-pass">Contraseña</label>
                  <input
                    className="input"
                    id="sign-pass"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    required
                    autoFocus
                  />
                </div>
                <div className="field">
                  <label htmlFor="sign-code">Código del teléfono</label>
                  <input
                    className="input mono"
                    id="sign-code"
                    name="totp"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                  />
                </div>
              </div>
              {error && (
                <p className="alert alert-danger mt-3" role="alert">
                  {error}
                </p>
              )}
            </div>
            <div className="modal-foot">
              <button className="btn btn-secondary" type="button" onClick={() => setModal(null)}>
                Cancelar
              </button>
              <button className="btn btn-primary" type="submit" disabled={busy === "sign"}>
                {busy === "sign" ? "Firmando…" : "Firmar"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {modal === "amend" && (
        <Modal title="Crear enmienda · Ingreso" onClose={() => setModal(null)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              setBusy("amend");
              setError(null);
              const r = await amendAdmissionAction(code, String(f.get("reason") ?? ""));
              setBusy(null);
              if (!r.ok) return setError(r.error);
              setModal(null);
              setMessage("Enmienda abierta. La versión firmada quedó guardada.");
              router.refresh();
            }}
          >
            <div className="modal-body">
              <p className="field-hint" style={{ marginBottom: 12 }}>
                La versión firmada actual se conserva íntegra con su firma. El documento vuelve a borrador
                editable y requiere una nueva validación médica.
              </p>
              <div className="field">
                <label htmlFor="amend-reason">Motivo de la enmienda (obligatorio)</label>
                <textarea
                  className="textarea"
                  id="amend-reason"
                  name="reason"
                  rows={3}
                  required
                  minLength={5}
                  placeholder="Ej. Corrección de peso al nacer informado por enfermería"
                />
              </div>
              {error && (
                <p className="alert alert-danger mt-3" role="alert">
                  {error}
                </p>
              )}
            </div>
            <div className="modal-foot">
              <button className="btn btn-secondary" type="button" onClick={() => setModal(null)}>
                Cancelar
              </button>
              <button className="btn btn-primary" type="submit" disabled={busy === "amend"}>
                Crear enmienda
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
