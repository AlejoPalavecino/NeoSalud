import { redirect } from "next/navigation";
import { requirePendingSession } from "@/server/auth";
import { CodeForm } from "./code-form";

export const metadata = { title: "Código de verificación · NeoSalud" };

export default async function CodePage() {
  const s = await requirePendingSession();
  if (!s.user.hasTotp) redirect("/ingresar/configurar-2fa");
  if (s.mfaVerified) redirect("/inicio");
  return (
    <>
      <h1 className="text-2xl font-semibold">Código de verificación</h1>
      <p className="mt-1 mb-5 text-md text-muted">
        Hola, {s.user.fullName}. Escribí el código de 6 números que muestra la app de autenticación de tu
        teléfono.
      </p>
      <CodeForm />
    </>
  );
}
