"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import { loginAction } from "./actions";

export function LoginForm() {
  const [state, action] = useActionState(loginAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <div className="field">
        <label htmlFor="username">Usuario</label>
        <input
          id="username"
          name="username"
          className="input"
          autoComplete="username"
          autoCapitalize="none"
          required
          autoFocus
        />
      </div>
      <div className="field">
        <label htmlFor="password">Contraseña</label>
        <input
          id="password"
          name="password"
          type="password"
          className="input"
          autoComplete="current-password"
          required
        />
      </div>
      {state?.error && (
        <p className="alert alert-danger" role="alert">
          {state.error}
        </p>
      )}
      <SubmitButton pendingText="Verificando…">Continuar</SubmitButton>
    </form>
  );
}
