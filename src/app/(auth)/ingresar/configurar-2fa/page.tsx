import { redirect } from "next/navigation";
import { auth, requirePendingSession } from "@/server/auth";
import { EnrollForm } from "./enroll-form";

export const metadata = { title: "Configurar verificación en dos pasos · NeoSalud" };

export default async function EnrollPage() {
  const s = await requirePendingSession();
  if (s.user.hasTotp) redirect(s.mfaVerified ? "/inicio" : "/ingresar/codigo");
  const { secret, qrSvg } = await auth.startTotpEnrollment(s);
  return (
    <>
      <h1 className="text-2xl font-semibold">Verificación en dos pasos</h1>
      <p className="mt-1 mb-4 text-md text-muted">
        Es obligatoria para todo el equipo: el sistema se usa desde internet y guarda datos de salud.
      </p>
      <EnrollForm qrSvg={qrSvg} secret={secret} />
    </>
  );
}
