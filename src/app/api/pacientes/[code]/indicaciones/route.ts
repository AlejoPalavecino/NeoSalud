import { handleIndicationsDownload } from "@/server/clinical/download-routes";
import { parseFormat } from "@/server/clinical/downloads";

// Hoja de indicaciones provisoria (docs/12 PED-21, D23): la sección 6 del documento de ingreso vigente,
// tal cual, en ?formato=pdf|docx|html. Sin esa sección responde 409. Queda en auditoría.

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const format = parseFormat(new URL(req.url).searchParams.get("formato"));
  if (!format) return new Response("Formato inválido", { status: 400 });
  return handleIndicationsDownload(decodeURIComponent(code), format);
}
