"use client";

import { useState } from "react";
import { validateDocumentAction } from "@/app/(app)/pacientes/[code]/document-actions";

// Ventana y formulario de firma médica: los usan el borrador de la ficha y Mi guardia, para que la
// firma pase siempre por el mismo camino (contraseña + código del teléfono, validateDocumentAction).

export function Modal({
  title,
  children,
  className,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className={`modal-dialog${className ? ` ${className}` : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="draft-modal-title"
      >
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

export function SignDialog({
  code,
  kind,
  title,
  beforeSign,
  onClose,
  onSigned,
}: {
  code: string;
  kind: "admission" | "epicrisis";
  title: string;
  /** Por ejemplo, guardar lo pendiente de la ficha antes de firmar. */
  beforeSign?: () => Promise<void>;
  onClose: () => void;
  onSigned: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal title={title} onClose={onClose}>
      <form
        // onSubmit (no «action»): así un intento fallido no borra la contraseña escrita.
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          setBusy(true);
          await beforeSign?.();
          setError(null);
          const r = await validateDocumentAction(
            code,
            kind,
            String(f.get("password") ?? ""),
            String(f.get("totp") ?? ""),
          );
          setBusy(false);
          if (!r.ok) return setError(r.error);
          onSigned();
        }}
      >
        <div className="modal-body">
          <p className="field-hint" style={{ marginBottom: 12 }}>
            La firma queda registrada con tu nombre, matrícula, fecha y hora y una huella (SHA-256) del texto.
            Confirmá tu identidad.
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
          <button className="btn btn-secondary" type="button" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? "Firmando…" : "Firmar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
