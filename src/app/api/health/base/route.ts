import { prisma } from "@/server/db/client";

// Salud con la base incluida: la usan el despliegue (para decidir si vuelve atrás) y el monitoreo
// externo. No expone datos ni el detalle del error.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await prisma.institutionSettings.count();
    return Response.json({ status: "ok" });
  } catch {
    return Response.json({ status: "error" }, { status: 503 });
  }
}
