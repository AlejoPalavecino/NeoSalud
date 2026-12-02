"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import { changePasswordAction } from "../actions";

export function ChangePasswordForm({ minLength }: { minLength: number }) {
  const [state, action] = useActionState(changePasswordAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <div className="field">
        <label htmlFor="current">Contraseña actual</label>
        <input
          id="current"
          name="current"
          type="password"
          className="input"
          autoComplete="current-password"
          required
        />
      </div>
      <div className="field">
        <label htmlFor="next">Contraseña nueva</label>
        <input
          id="next"
          name="next"
          type="password"
          className="input"
          autoComplete="new-password"
          minLength={minLength}
          required
        />
        <span className="field-hint">
          Al menos {minLength} caracteres. Una frase de varias palabras es fácil de recordar y segura.
        </span>
      </div>
      <div className="field">
        <label htmlFor="confirm">Repetir contraseña nueva</label>
        <input
          id="confirm"
          name="confirm"
          type="password"
          className="input"
          autoComplete="new-password"
          required
        />
      </div>
      {state?.error && (
        <p className="alert alert-danger" role="alert">
          {state.error}
        </p>
      )}
      <SubmitButton pendingText="Guardando…">Guardar contraseña</SubmitButton>
    </form>
  );
}
