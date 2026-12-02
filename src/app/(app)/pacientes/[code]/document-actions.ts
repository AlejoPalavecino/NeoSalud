"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/server/access";
import { auth, currentClient } from "@/server/auth";
import { userMessage } from "@/server/clinical/actions-support";
import {
  amendDocument,
  DocumentRuleError,
  generateDocument,
  saveDraftBody,
  validateDocument,
} from "@/server/clinical/documents";
type DocumentKind = "admission" | "epicrisis";
import { prisma } from "@/server/db/client";

// ---------------------------------------------------------------------------------------------
// Borrador, firma y enmienda de los documentos (ingreso y epicrisis).

export type DocResult = { ok: true; version?: number } | { ok: false; error: string };

function docError(e: unknown): DocResult {
  if (e instanceof DocumentRuleError) return { ok: false, error: e.message };
  return { ok: false, error: userMessage(e) };
}

const KINDS: readonly DocumentKind[] = ["admission", "epicrisis"];

async function admissionOf(code: string) {
  return prisma.admission.findUnique({ where: { code } });
}

/** Lo que cambia al firmar o enmendar: el paso del paciente, Inicio y la lista de internación. */
function revalidateAll(code: string) {
  revalidatePath(`/pacientes/${code}`, "layout");
  revalidatePath("/inicio");
  revalidatePath("/hospitalizacion");
}

export async function generateDraftAction(code: string, kind: DocumentKind): Promise<DocResult> {
  const session = await requirePermission("editClinical");
  if (!KINDS.includes(kind)) return { ok: false, error: "Documento inexistente" };
  const a = await admissionOf(code);
  if (!a) return { ok: false, error: "Internación inexistente" };
  try {
    const d = await generateDocument(
      prisma,
      { userId: session.user.id, role: session.user.role },
      a.id,
      kind,
      await currentClient(),
    );
    revalidatePath(`/pacientes/${code}`, "layout");
    return { ok: true, version: d.version };
  } catch (e) {
    return docError(e);
  }
}

export async function saveDraftAction(
  code: string,
  docId: string,
  body: string,
  version: number,
): Promise<DocResult> {
  const session = await requirePermission("editClinical");
  try {
    const d = await saveDraftBody(
      prisma,
      { userId: session.user.id, role: session.user.role },
      docId,
      body,
      version,
      await currentClient(),
    );
    return { ok: true, version: d.version };
  } catch (e) {
    return docError(e);
  }
}

export async function validateDocumentAction(
  code: string,
  kind: DocumentKind,
  password: string,
  totp: string,
): Promise<DocResult> {
  const session = await requirePermission("signDocuments");
  if (!KINDS.includes(kind)) return { ok: false, error: "Documento inexistente" };
  const a = await admissionOf(code);
  if (!a) return { ok: false, error: "Internación inexistente" };
  try {
    await validateDocument(
      prisma,
      auth,
      { userId: session.user.id, role: session.user.role },
      a.id,
      kind,
      { password, code: totp },
      await currentClient(),
    );
    revalidateAll(code);
    return { ok: true };
  } catch (e) {
    return docError(e);
  }
}

export async function amendDocumentAction(
  code: string,
  kind: DocumentKind,
  reason: string,
): Promise<DocResult> {
  const session = await requirePermission("signDocuments");
  if (!KINDS.includes(kind)) return { ok: false, error: "Documento inexistente" };
  const a = await admissionOf(code);
  if (!a) return { ok: false, error: "Internación inexistente" };
  try {
    await amendDocument(
      prisma,
      { userId: session.user.id, role: session.user.role },
      a.id,
      kind,
      reason,
      await currentClient(),
    );
    revalidateAll(code);
    return { ok: true };
  } catch (e) {
    return docError(e);
  }
}
