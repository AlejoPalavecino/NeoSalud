"use client";

import { useActionState } from "react";
import { uploadBatchAction, type UploadState } from "@/app/(app)/importar/actions";
import { SubmitButton } from "@/components/ui/submit-button";

// Carga de la planilla (maqueta viewImportar, paso 1). El análisis se hace en el servidor.

export function UploadForm() {
  const [state, action] = useActionState<UploadState, FormData>(uploadBatchAction, undefined);
  return (
    <form action={action} className="dropzone">
      <strong style={{ display: "block", color: "var(--navy)", marginBottom: 6 }}>
        Cargar planilla Excel desde tu equipo
      </strong>
      <p className="field-hint" style={{ margin: "0 0 14px" }}>
        Solo .xlsx con la plantilla oficial (hasta 2 MB y 500 filas). Nada se guarda hasta revisar y
        confirmar.
      </p>
      <label className="sr-only" htmlFor="import-file">
        Planilla .xlsx
      </label>
      <input
        id="import-file"
        name="file"
        type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        required
      />
      <div style={{ marginTop: 14 }}>
        <SubmitButton pendingText="Validando planilla…">Subir y validar</SubmitButton>
      </div>
      {state?.error && (
        <div className="banner banner-danger" role="alert" style={{ marginTop: 14 }}>
          {state.error}
        </div>
      )}
    </form>
  );
}
