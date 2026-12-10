import { handleDocumentDownload } from "@/server/clinical/download-routes";

// Descarga del PDF de un documento clínico. Exige sesión completa y permiso de ver pacientes;
// cada descarga queda en auditoría. ?html=1 devuelve la vista de impresión (sin Gotenberg).

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const asHtml = new URL(req.url).searchParams.get("html") === "1";
  return handleDocumentDownload(id, asHtml ? "html" : "pdf");
}
