import { handleDocumentDownload } from "@/server/clinical/download-routes";

// Descarga en Word (.docx) de un documento clínico, con el mismo texto que el PDF (docs/12 PED-20).
// Un borrador lleva «BORRADOR» en el encabezado y en el nombre del archivo. Queda en auditoría.

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return handleDocumentDownload(id, "docx");
}
