import { redirect } from "next/navigation";
import { currentSession } from "@/server/auth";
import { LoginForm } from "./login-form";

export const metadata = { title: "Ingresar · NeoSalud" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ bloqueado?: string }> }) {
  const s = await currentSession();
  if (s?.mfaVerified) redirect("/inicio");
  const { bloqueado } = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-semibold">Ingresar</h1>
      <p className="mt-1 mb-5 text-md text-muted">
        Con tu usuario y contraseña. Después te pedimos el código del teléfono.
      </p>
      {bloqueado && (
        <p className="alert alert-danger mb-4" role="alert">
          Demasiados códigos incorrectos: el usuario quedó bloqueado unos minutos.
        </p>
      )}
      <LoginForm />
    </>
  );
}
