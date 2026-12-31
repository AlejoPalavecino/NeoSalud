import { handleIndicationsDownload } from "@/server/clinical/download-routes";
import { parseFormat } from "@/server/clinical/downloads";

// Hoja de indicaciones (docs/17 PED-59), con lo que se haya editado, en ?formato=pdf|docx|html. Sin
// ingreso con su sección 6 responde 409. Queda en auditoría.

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const format = parseFormat(new URL(req.url).searchParams.get("formato"));
  if (!format) return new Response("Formato inválido", { status: 400 });
  return handleIndicationsDownload(decodeURIComponent(code), format);
}
