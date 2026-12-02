import { redirect } from "next/navigation";
import { requirePendingSession } from "@/server/auth";
import { PASSWORD_MIN_LENGTH } from "@/server/security/password";
import { ChangePasswordForm } from "./change-password-form";

export const metadata = { title: "Cambiar contraseña · NeoSalud" };

export default async function ChangePasswordPage() {
  const s = await requirePendingSession();
  if (!s.mfaVerified) redirect("/ingresar/codigo");
  return (
    <>
      <h1 className="text-2xl font-semibold">Cambiar contraseña</h1>
      <p className="mt-1 mb-5 text-md text-muted">
        {s.user.mustChangePassword
          ? "Es tu primer ingreso: elegí una contraseña propia."
          : "Al cambiarla se cierran tus otras sesiones abiertas."}
      </p>
      <ChangePasswordForm minLength={PASSWORD_MIN_LENGTH} />
    </>
  );
}
