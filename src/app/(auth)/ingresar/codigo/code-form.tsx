"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import { logoutAction, verifyCodeAction } from "../actions";

export function CodeForm() {
  const [state, action] = useActionState(verifyCodeAction, undefined);
  const [recovery, setRecovery] = useState(false);
  return (
    <>
      <form action={action} className="flex flex-col gap-4" noValidate>
        <div className="field">
          <label htmlFor="code">{recovery ? "Código de recuperación" : "Código de 6 números"}</label>
          {recovery ? (
            <input
              id="code"
              name="code"
              className="input mono"
              autoComplete="off"
              placeholder="XXXXX-XXXXX"
              required
              autoFocus
            />
          ) : (
            <input
              id="code"
              name="code"
              className="input mono text-xl tracking-[0.3em]"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              autoFocus
            />
          )}
          {recovery && <span className="field-hint">Cada código de recuperación sirve una sola vez.</span>}
        </div>
        {state?.error && (
          <p className="alert alert-danger" role="alert">
            {state.error}
          </p>
        )}
        <SubmitButton pendingText="Verificando…">Ingresar</SubmitButton>
      </form>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <button type="button" className="btn btn-ghost" onClick={() => setRecovery((r) => !r)}>
          {recovery ? "Usar el código del teléfono" : "No tengo el teléfono"}
        </button>
        <form action={logoutAction}>
          <button type="submit" className="btn btn-ghost">
            Cancelar
          </button>
        </form>
      </div>
    </>
  );
}
