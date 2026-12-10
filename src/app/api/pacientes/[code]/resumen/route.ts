import { handleSummaryDownload } from "@/server/clinical/download-routes";
import { parseFormat } from "@/server/clinical/downloads";

// Resumen de internación sin alta (docs/12 PED-19, D13): ?corte=AAAA-MM-DD (entre el ingreso y hoy) y
// ?formato=pdf|docx|html. Solo para internados; no cambia el estado ni la epicrisis. Queda en auditoría.

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const q = new URL(req.url).searchParams;
  const format = parseFormat(q.get("formato"));
  if (!format) return new Response("Formato inválido", { status: 400 });
  return handleSummaryDownload(decodeURIComponent(code), q.get("corte") ?? "", format);
}
