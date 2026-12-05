"use client";

import { useActionState } from "react";
import type { ConfigState } from "@/app/(app)/configuracion/actions";

// Formulario de un panel de Configuración con su aviso de resultado.
export function ConfigForm({
  action,
  children,
  canEdit,
  submitLabel = "Guardar",
  className,
}: {
  action: (p: ConfigState, f: FormData) => Promise<ConfigState>;
  children: React.ReactNode;
  canEdit: boolean;
  submitLabel?: string;
  /** Clase del <form> (las tarjetas de plantillas lo usan con display: contents). */
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className={className}>
      <fieldset disabled={!canEdit} className="contents">
        {children}
      </fieldset>
      {/* Mensajes y botón juntos al pie: una sola fila cuando el formulario es una tarjeta. */}
      <div className="config-form-foot">
        {state?.error && (
          <p className="alert alert-danger mt-3" role="alert">
            {state.error}
          </p>
        )}
        {state?.message && (
          <p className="alert alert-ok mt-3" role="status">
            {state.message}
          </p>
        )}
        {canEdit && (
          <div className="form-actions">
            <button className="btn btn-primary btn-sm" type="submit" disabled={pending}>
              {submitLabel}
            </button>
          </div>
        )}
      </div>
    </form>
  );
}
