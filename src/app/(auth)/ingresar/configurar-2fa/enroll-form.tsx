"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import { confirmEnrollmentAction, finishEnrollmentAction } from "../actions";

export function EnrollForm({ qrSvg, secret }: { qrSvg: string; secret: string }) {
  const [state, action] = useActionState(confirmEnrollmentAction, undefined);

  if (state?.recoveryCodes) {
    return (
      <div className="flex flex-col gap-4">
        <p className="alert alert-ok" role="status">
          Listo: la verificación en dos pasos quedó activada.
        </p>
        <div>
          <h2 className="text-lg font-semibold">Códigos de recuperación</h2>
          <p className="text-sm text-muted">
            Guardalos en un lugar seguro (por ejemplo, impresos). Sirven para entrar si perdés el teléfono;
            cada uno se usa una sola vez. <strong>No se vuelven a mostrar.</strong>
          </p>
        </div>
        <ul className="mono grid grid-cols-2 gap-2 rounded-lg bg-surface-sunken p-4 text-md">
          {state.recoveryCodes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <form action={finishEnrollmentAction}>
          <input type="hidden" name="deviceToken" value={state.deviceToken ?? ""} />
          <SubmitButton className="btn btn-primary w-full">Ya los guardé, continuar</SubmitButton>
        </form>
      </div>
    );
  }

  return (
    <>
      <ol className="mb-5 list-decimal space-y-1 pl-5 text-md">
        <li>
          Instalá en tu teléfono una app de autenticación (Google Authenticator, Microsoft Authenticator u
          otra).
        </li>
        <li>En la app, agregá una cuenta escaneando este código.</li>
        <li>Escribí el código de 6 números que aparece.</li>
      </ol>
      <div className="mb-3 flex justify-center">
        <div
          className="w-48 rounded-lg border border-border bg-surface p-2"
          role="img"
          aria-label="Código QR para la app de autenticación"
          dangerouslySetInnerHTML={{ __html: qrSvg }}
        />
      </div>
      <details className="mb-5 text-sm text-muted">
        <summary className="cursor-pointer">No puedo escanear el código</summary>
        <p className="mt-2">
          Cargá esta clave a mano en la app:{" "}
          <span className="mono break-all text-ink">{secret.match(/.{1,4}/g)?.join(" ")}</span>
        </p>
      </details>
      <form action={action} className="flex flex-col gap-4" noValidate>
        <div className="field">
          <label htmlFor="code">Código de 6 números</label>
          <input
            id="code"
            name="code"
            className="input mono text-xl tracking-[0.3em]"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
          />
        </div>
        {state?.error && (
          <p className="alert alert-danger" role="alert">
            {state.error}
          </p>
        )}
        <SubmitButton pendingText="Verificando…">Activar</SubmitButton>
      </form>
    </>
  );
}
