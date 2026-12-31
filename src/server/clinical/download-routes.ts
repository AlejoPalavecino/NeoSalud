import { hasPermission } from "@/server/access";
import { writeAudit } from "@/server/audit/audit";
import { currentClient, currentSession } from "@/server/auth";
import { prisma } from "@/server/db/client";
import {
  documentDownload,
  downloadResponse,
  indicationsDownload,
  NoIndicationsError,
  outputResponse,
  summaryDownload,
  SummaryRuleError,
  type Format,
} from "./downloads";
import { todayAR } from "./today";

// Manejadores de las rutas de descarga: sesión completa, permiso de ver pacientes y auditoría de
// cada descarga (quién, cuándo, qué documento y formato).

type Session = NonNullable<Awaited<ReturnType<typeof currentSession>>>;

async function authorized(): Promise<{ session: Session } | { error: Response }> {
  const session = await currentSession();
  if (!session?.mfaVerified || session.user.mustChangePassword)
    return { error: new Response("No autorizado", { status: 401 }) };
  if (!(await hasPermission(session, "viewClinical")))
    return { error: new Response("No encontrado", { status: 404 }) };
  return { session };
}

async function audit(session: Session, action: string, code: string, diff: Record<string, string>) {
  const client = await currentClient();
  await prisma.$transaction((tx) =>
    writeAudit(tx, {
      userId: session.user.id,
      role: session.user.role,
      action,
      entity: "admission",
      entityId: code,
      ip: client.ip,
      diff,
    }),
  );
}

/** Ingreso o epicrisis (borrador o firmado) en PDF, Word o vista de impresión. */
export async function handleDocumentDownload(id: string, format: Format): Promise<Response> {
  const auth = await authorized();
  if ("error" in auth) return auth.error;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("No encontrado", { status: 404 });
  const d = await documentDownload(prisma, id);
  if (!d) return new Response("No encontrado", { status: 404 });
  await audit(auth.session, format === "docx" ? "document.docx" : "document.pdf", d.code, {
    ...d.audit,
    format,
  });
  return downloadResponse(format, d.input, d.file);
}

/** Resumen de internación sin alta a una fecha de corte (PED-19). */
export async function handleSummaryDownload(
  code: string,
  cutDate: string,
  format: Format,
): Promise<Response> {
  const auth = await authorized();
  if ("error" in auth) return auth.error;
  let d;
  try {
    d = await summaryDownload(prisma, code, cutDate, todayAR());
  } catch (e) {
    if (e instanceof SummaryRuleError)
      return new Response(e.message, {
        status: 400,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    throw e;
  }
  if (!d) return new Response("No encontrado", { status: 404 });
  await audit(auth.session, "document.summary", d.code, { ...d.audit, format });
  return downloadResponse(format, d.input, d.file);
}

/** Hoja de indicaciones (docs/17 PED-59): la editada o la que sale del ingreso vigente. */
export async function handleIndicationsDownload(code: string, format: Format): Promise<Response> {
  const auth = await authorized();
  if ("error" in auth) return auth.error;
  let d;
  try {
    d = await indicationsDownload(prisma, code);
  } catch (e) {
    if (e instanceof NoIndicationsError)
      return new Response(e.message, {
        status: 409,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    throw e;
  }
  if (!d) return new Response("No encontrado", { status: 404 });
  await audit(auth.session, "document.indications", d.code, { ...d.audit, format });
  return outputResponse(format, d.output, d.file);
}
