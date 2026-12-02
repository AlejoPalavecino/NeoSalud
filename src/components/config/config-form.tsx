"use client";

import { useActionState } from "react";
import type { ConfigState } from "@/app/(app)/configuracion/actions";

// Formulario de un panel de Configuración con su aviso de resultado.
export function ConfigForm({
  action,
  children,
  canEdit,
  submitLabel = "Guardar",
}: {
  action: (p: ConfigState, f: FormData) => Promise<ConfigState>;
  children: React.ReactNode;
  canEdit: boolean;
  submitLabel?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <fieldset disabled={!canEdit} className="contents">
        {children}
      </fieldset>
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
    </form>
  );
}
