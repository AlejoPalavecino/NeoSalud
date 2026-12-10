import { env } from "@/server/env";

// PDF institucional del documento (docs/02 §2.3): membrete, texto y bloque de firma.
// Lo genera Gotenberg (Chromium en un contenedor de la red interna): ningún dato sale del servidor.

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type PdfInput = {
  institution: string;
  title: string;
  patient: { fullName: string; code: string; hc: string | null };
  body: string;
  /** «summary»: resumen de internación sin alta (PED-19), sin circuito de firma (D13). */
  status: "draft" | "validated" | "amended" | "summary" | "indications";
  signer: { fullName: string; license: string | null } | null;
  validatedAt: Date | null;
  sha256: string | null;
  amendReason: string | null;
  generatedAt: Date;
};

const dateTime = (d: Date) =>
  new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "America/Argentina/Buenos_Aires",
  })
    .format(d)
    .replace(",", "");

/** Documentos sin circuito de firma propio: llevan esta aclaración en lugar del bloque de firma. */
const UNSIGNED_NOTES: Partial<Record<PdfInput["status"], string>> = {
  summary: "Resumen generado por la aplicación, sin validación médica. No constituye epicrisis ni alta.",
  // PED-21 provisoria (D23): copia la sección 6 del ingreso; la firma va en los espacios de la hoja.
  indications:
    "Hoja provisoria generada por la aplicación con la sección 6 del ingreso. Formato a confirmar con el servicio.",
};

/**
 * El mismo documento que el PDF, como texto (para Word, PED-20): encabezado, marca de borrador o de
 * versión reemplazada, paciente, motivo de enmienda, cuerpo y bloque de firma.
 */
export function documentPlainText(d: PdfInput): string {
  const signature = UNSIGNED_NOTES[d.status]
    ? [UNSIGNED_NOTES[d.status]!]
    : d.status === "draft"
      ? ["Documento sin validar. Requiere revisión y firma médica."]
      : [
          `Firmado por: ${d.signer?.fullName ?? "—"}${d.signer?.license ? ` · ${d.signer.license}` : ""}`,
          `Fecha y hora: ${d.validatedAt ? dateTime(d.validatedAt) : "—"}`,
          `Huella del texto (SHA-256): ${d.sha256 ?? "—"}`,
        ];
  return [
    `${d.institution} · Emitido ${dateTime(d.generatedAt)} · NeoSalud`,
    ...(d.status === "draft" ? ["BORRADOR — sin validez"] : []),
    ...(d.status === "amended" ? ["VERSIÓN REEMPLAZADA POR UNA ENMIENDA"] : []),
    d.title.toUpperCase(),
    `${d.patient.fullName} · ID ${d.patient.code}${d.patient.hc ? ` · HC ${d.patient.hc}` : ""}`,
    ...(d.amendReason ? [`Enmienda. Motivo: ${d.amendReason}`] : []),
    "",
    d.body,
    "",
    ...signature,
  ].join("\n");
}

export function documentHtml(d: PdfInput): string {
  const watermark =
    d.status === "draft"
      ? `<div class="watermark">BORRADOR — sin validez</div>`
      : d.status === "amended"
        ? `<div class="watermark">VERSIÓN REEMPLAZADA POR UNA ENMIENDA</div>`
        : "";
  const signature = UNSIGNED_NOTES[d.status]
    ? `<p class="unsigned">${UNSIGNED_NOTES[d.status]}</p>`
    : d.status === "draft"
      ? `<p class="unsigned">Documento sin validar. Requiere revisión y firma médica.</p>`
      : `<table class="sign">
          <tr><th>Firmado por</th><td>${esc(d.signer?.fullName ?? "—")}${d.signer?.license ? ` · ${esc(d.signer.license)}` : ""}</td></tr>
          <tr><th>Fecha y hora</th><td>${d.validatedAt ? dateTime(d.validatedAt) : "—"}</td></tr>
          <tr><th>Huella del texto (SHA-256)</th><td class="mono">${esc(d.sha256 ?? "—")}</td></tr>
        </table>
        <p class="note">Validación electrónica dentro del sistema NeoSalud (usuario, contraseña y segundo factor). La huella permite comprobar que el texto no cambió.</p>`;
  return `<!DOCTYPE html>
<html lang="es-AR"><head><meta charset="utf-8"><title>${esc(d.title)} · ${esc(d.patient.code)}</title>
<style>
  @page { size: A4; margin: 18mm 16mm 20mm; }
  body { font-family: "DejaVu Sans", Arial, sans-serif; color: #1b2b2c; font-size: 10pt; }
  header { border-bottom: 2px solid #0f6b6e; padding-bottom: 8px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: flex-end; }
  header .inst { font-size: 13pt; font-weight: 700; color: #0f6b6e; }
  header .meta { text-align: right; font-size: 9pt; color: #5b6764; }
  h1 { font-size: 12pt; margin: 0 0 4px; }
  .patient { font-size: 9.5pt; margin-bottom: 10px; }
  pre { font-family: "DejaVu Sans Mono", "Courier New", monospace; font-size: 8.6pt; white-space: pre-wrap; line-height: 1.35; margin: 0; }
  .watermark { border: 2px solid #9c3a26; color: #9c3a26; font-weight: 700; text-align: center; padding: 4px; margin-bottom: 10px; letter-spacing: .05em; }
  .sign { margin-top: 18px; border-collapse: collapse; width: 100%; font-size: 9pt; page-break-inside: avoid; }
  .sign th { text-align: left; width: 34%; padding: 4px 6px; background: #e3f0ee; }
  .sign td { padding: 4px 6px; border-bottom: 1px solid #e4dccb; }
  .mono { font-family: "DejaVu Sans Mono", monospace; font-size: 8pt; word-break: break-all; }
  .note, .unsigned { font-size: 8.5pt; color: #5b6764; margin-top: 8px; }
  .amend { font-size: 9pt; margin-bottom: 8px; }
</style></head>
<body>
  <header>
    <div class="inst">${esc(d.institution)}</div>
    <div class="meta">Emitido ${dateTime(d.generatedAt)}<br>NeoSalud</div>
  </header>
  ${watermark}
  <h1>${esc(d.title)}</h1>
  <div class="patient"><strong>${esc(d.patient.fullName)}</strong> · ID ${esc(d.patient.code)}${d.patient.hc ? ` · HC ${esc(d.patient.hc)}` : ""}</div>
  ${d.amendReason ? `<div class="amend">Enmienda. Motivo: ${esc(d.amendReason)}</div>` : ""}
  <pre>${esc(d.body)}</pre>
  ${signature}
</body></html>`;
}

export class PdfUnavailableError extends Error {}

/** Convierte el HTML con Gotenberg (POST /forms/chromium/convert/html). */
export async function renderPdf(html: string): Promise<ArrayBuffer> {
  const url = env().GOTENBERG_URL;
  if (!url) throw new PdfUnavailableError("GOTENBERG_URL no configurada");
  const form = new FormData();
  form.append("files", new Blob([html], { type: "text/html" }), "index.html");
  form.append("printBackground", "true");
  form.append("preferCssPageSize", "true");
  let res: Response;
  try {
    res = await fetch(`${url.replace(/\/$/, "")}/forms/chromium/convert/html`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new PdfUnavailableError("El generador de PDF no responde");
  }
  if (!res.ok) throw new PdfUnavailableError(`El generador de PDF respondió ${res.status}`);
  return res.arrayBuffer();
}
