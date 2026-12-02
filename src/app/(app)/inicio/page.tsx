import { logoutAction } from "@/app/(auth)/ingresar/actions";
import { requireUser } from "@/server/auth";

// Provisoria hasta TASK-004 (estructura de pantallas).
export default async function InicioPage({
  searchParams,
}: {
  searchParams: Promise<{ dispositivo?: string }>;
}) {
  const s = await requireUser();
  const { dispositivo } = await searchParams;
  return (
    <main className="mx-auto max-w-3xl p-8">
      {dispositivo === "nuevo" && (
        <p className="alert alert-info mb-4" role="status">
          Ingresaste desde un dispositivo nuevo. Si no fuiste vos, cambiá la contraseña y avisá a jefatura.
        </p>
      )}
      <h1 className="text-2xl font-semibold">Hola, {s.user.fullName}</h1>
      <form action={logoutAction} className="mt-4">
        <button className="btn btn-secondary">Salir</button>
      </form>
    </main>
  );
}
