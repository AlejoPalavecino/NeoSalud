import { generateInternmentSummary } from "@/clinical-engine/drafts";
import { sheetText } from "@/clinical-engine/indication-sheet";
import { getSettings } from "@/server/config/settings";
import type { Db } from "@/server/db/client";
import { DOCX_MIME, textToDocx } from "./docx";
import { documentHtml, documentPlainText, PdfUnavailableError, renderPdf, type PdfInput } from "./pdf";
import { indicationSheetHtml } from "./indication-html";
import { loadSheet } from "./indication-sheet";
import { loadAdmissions } from "./record";
import { todayAR } from "./today";

// Descargas de documentos clínicos en PDF, Word o vista de impresión (docs/12 PED-19, PED-20, D12).
// El PDF y el Word salen del mismo texto; las rutas autorizan y auditan cada descarga.

export type Format = "pdf" | "docx" | "html";

export function parseFormat(v: string | null): Format | null {
  return v === null || v === "pdf" ? "pdf" : v === "docx" || v === "html" ? v : null;
}

const TITLES = { admission: "Ingreso · Unidad de Neonatología", epicrisis: "Epicrisis neonatal" } as const;

/** Documento firmado o borrador (ingreso o epicrisis), listo para descargar. */
export async function documentDownload(db: Db, id: string) {
  const doc = await db.clinicalDocument.findUnique({
    where: { id },
    include: { admission: { include: { patient: true } } },
  });
  if (!doc) return null;
  const [settings, signer] = await Promise.all([
    getSettings(db),
    doc.validatedById
      ? db.user.findUnique({ where: { id: doc.validatedById }, select: { fullName: true, license: true } })
      : null,
  ]);
  const input: PdfInput = {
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
  };
  return {
    input,
    code: doc.admission.code,
    file: `${doc.admission.code}-${doc.kind}${doc.status === "draft" ? "-borrador" : ""}`,
    audit: { document: doc.id, kind: doc.kind, status: doc.status },
  };
}

export class SummaryRuleError extends Error {}

const ACTIVE = new Set(["hospitalizado", "ingreso_incompleto"]);

/**
 * Resumen de internación sin alta (PED-19, D13): solo para internados, con fecha de corte entre el
 * ingreso y hoy. No cambia el estado del paciente ni la epicrisis: no escribe nada salvo la auditoría.
 */
export async function summaryDownload(db: Db, code: string, cutDate: string, today: string) {
  const [a] = await loadAdmissions(db, { code });
  if (!a) return null;
  if (!ACTIVE.has(a.raw.status))
    throw new SummaryRuleError("El resumen de internación es solo para pacientes internados.");
  const from = (a.record.values.admitDate as string) || (a.record.values.birthDate as string) || "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cutDate) || cutDate > today || (from && cutDate < from))
    throw new SummaryRuleError("La fecha de corte va desde el ingreso hasta hoy.");
  const settings = await getSettings(db);
  const input: PdfInput = {
    institution: settings.name,
    title: "Resumen de internación",
    patient: { fullName: a.record.fullName, code: a.record.code, hc: a.raw.patient.hc },
    body: generateInternmentSummary(a.record, cutDate, today),
    status: "summary",
    signer: null,
    validatedAt: null,
    sha256: null,
    amendReason: null,
    generatedAt: new Date(),
  };
  return {
    input,
    code: a.record.code,
    file: `${a.record.code}-resumen-internacion-${cutDate}`,
    audit: { cutDate },
  };
}

/** Hoja de indicaciones (docs/17 PED-59): la editada o, si nadie la editó, la sección 6 del ingreso. */
export class NoIndicationsError extends Error {}

export async function indicationsDownload(db: Db, code: string, today = todayAR()) {
  const sheet = await loadSheet(db, code, today);
  if (sheet === undefined) return null;
  if (!sheet)
    throw new NoIndicationsError(
      "La hoja necesita el documento de ingreso con su sección «6. INDICACIONES».",
    );
  const { name } = await getSettings(db);
  return {
    output: {
      title: "Hoja de indicaciones",
      html: indicationSheetHtml(name, sheet.info, sheet.blocks, code),
      text: `${name}\n${sheetText(sheet.info, sheet.blocks)}`,
    },
    code,
    file: `${code}-indicaciones${sheet.signed ? "" : "-borrador"}`,
    audit: {
      document: sheet.documentId ?? "",
      status: sheet.signed ? "validated" : "draft",
      edited: sheet.saved ? `v${sheet.version}` : "no",
    },
  };
}

/** Un documento listo para salir en cualquiera de los formatos. */
export type Output = { title: string; html: string; text: string };

/** Respuesta HTTP del documento en el formato pedido. */
export const downloadResponse = (format: Format, input: PdfInput, file: string): Promise<Response> =>
  outputResponse(
    format,
    { title: input.title, html: documentHtml(input), text: documentPlainText(input) },
    file,
  );

export async function outputResponse(format: Format, out: Output, file: string): Promise<Response> {
  if (format === "html")
    return new Response(out.html, {
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    });
  if (format === "docx")
    return new Response(Buffer.from(textToDocx(out.text, out.title)), {
      headers: {
        "Content-Type": DOCX_MIME,
        "Content-Disposition": `attachment; filename="${file}.docx"`,
        "Cache-Control": "no-store",
      },
    });
  try {
    const pdf = await renderPdf(out.html);
    return new Response(pdf, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${file}.pdf"`,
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
