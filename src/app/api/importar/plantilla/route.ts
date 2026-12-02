import { hasPermission } from "@/server/access";
import { currentSession } from "@/server/auth";
import { downloadHeaders } from "@/server/exports/csv";
import { importTemplate } from "@/server/imports/workbook";

// Plantilla oficial .xlsx de importación (maqueta: «Descargar plantilla»). No lleva datos.

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await currentSession();
  if (!session?.mfaVerified || session.user.mustChangePassword)
    return new Response("No autorizado", { status: 401 });
  if (!(await hasPermission(session, "importFiles")))
    return new Response("Tu rol no tiene permiso para importar", { status: 403 });
  return new Response(new Uint8Array(await importTemplate()), {
    headers: downloadHeaders(
      "plantilla_neosalud_v2.xlsx",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ),
  });
}
