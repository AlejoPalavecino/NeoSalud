import { hasPermission } from "@/server/access";
import { writeAudit } from "@/server/audit/audit";
import { currentClient, currentSession } from "@/server/auth";
import { documentHtml, PdfUnavailableError, renderPdf } from "@/server/clinical/pdf";
import { getSettings } from "@/server/config/settings";
import { prisma } from "@/server/db/client";

// Descarga del PDF de un documento clínico. Exige sesión completa y permiso de ver pacientes;
// cada descarga queda en auditoría. ?html=1 devuelve la vista de impresión (sin Gotenberg).

export const dynamic = "force-dynamic";

const TITLES = { admission: "Ingreso · Unidad de Neonatología", epicrisis: "Epicrisis neonatal" } as const;

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await currentSession();
  if (!session?.mfaVerified || session.user.mustChangePassword)
    return new Response("No autorizado", { status: 401 });
  if (!(await hasPermission(session, "viewClinical"))) return new Response("No encontrado", { status: 404 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("No encontrado", { status: 404 });
  const doc = await prisma.clinicalDocument.findUnique({
    where: { id },
    include: { admission: { include: { patient: true } } },
  });
  if (!doc) return new Response("No encontrado", { status: 404 });
  const [settings, signer] = await Promise.all([
    getSettings(prisma),
    doc.validatedById
      ? prisma.user.findUnique({
          where: { id: doc.validatedById },
          select: { fullName: true, license: true },
        })
      : null,
  ]);
  const html = documentHtml({
    institution: settings.name,
    title: TITLES[doc.kind],
    patient: {
      fullName: doc.admission.patient.fullName,
      code: doc.admission.code,
      hc: doc.admission.patient.hc,
    },
    body: doc.body,
    status: doc.status,
    signer,
    validatedAt: doc.validatedAt,
    sha256: doc.contentSha256,
    amendReason: doc.amendReason,
    generatedAt: new Date(),
  });
  const asHtml = new URL(req.url).searchParams.get("html") === "1";
  const client = await currentClient();
  await prisma.$transaction((tx) =>
    writeAudit(tx, {
      userId: session.user.id,
      role: session.user.role,
      action: "document.pdf",
      entity: "admission",
      entityId: doc.admission.code,
      ip: client.ip,
      diff: { document: doc.id, kind: doc.kind, status: doc.status, format: asHtml ? "html" : "pdf" },
    }),
  );
  if (asHtml)
    return new Response(html, {
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    });
  try {
    const pdf = await renderPdf(html);
    return new Response(pdf, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${doc.admission.code}-${doc.kind}${doc.status === "draft" ? "-borrador" : ""}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    if (e instanceof PdfUnavailableError)
      return new Response(
        `No se pudo generar el PDF (${e.message}). Probá la vista de impresión: agregá ?html=1 a la dirección.`,
        { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } },
      );
    throw e;
  }
}
