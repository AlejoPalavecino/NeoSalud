"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/server/access";
import { auth, currentClient } from "@/server/auth";
import { userMessage } from "@/server/clinical/actions-support";
import {
  amendDocument,
  DocumentRuleError,
  generateAdmissionDocument,
  saveDraftBody,
  validateAdmissionDocument,
} from "@/server/clinical/documents";
import { prisma } from "@/server/db/client";

// ---------------------------------------------------------------------------------------------
// Borrador, firma y enmienda del ingreso.

export type DocResult = { ok: true; version?: number } | { ok: false; error: string };

function docError(e: unknown): DocResult {
  if (e instanceof DocumentRuleError) return { ok: false, error: e.message };
  return { ok: false, error: userMessage(e) };
}

async function admissionOf(code: string) {
  return prisma.admission.findUnique({ where: { code } });
}

export async function generateDraftAction(code: string): Promise<DocResult> {
  const session = await requirePermission("editClinical");
  const a = await admissionOf(code);
  if (!a) return { ok: false, error: "Internación inexistente" };
  try {
    const d = await generateAdmissionDocument(
      prisma,
      { userId: session.user.id, role: session.user.role },
      a.id,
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

export async function validateAdmissionAction(
  code: string,
  password: string,
  totp: string,
): Promise<DocResult> {
  const session = await requirePermission("signDocuments");
  const a = await admissionOf(code);
  if (!a) return { ok: false, error: "Internación inexistente" };
  try {
    await validateAdmissionDocument(
      prisma,
      auth,
      { userId: session.user.id, role: session.user.role },
      a.id,
      { password, code: totp },
      await currentClient(),
    );
    revalidatePath(`/pacientes/${code}`, "layout");
    revalidatePath("/inicio");
    return { ok: true };
  } catch (e) {
    return docError(e);
  }
}

export async function amendAdmissionAction(code: string, reason: string): Promise<DocResult> {
  const session = await requirePermission("signDocuments");
  const a = await admissionOf(code);
  if (!a) return { ok: false, error: "Internación inexistente" };
  try {
    await amendDocument(
      prisma,
      { userId: session.user.id, role: session.user.role },
      a.id,
      "admission",
      reason,
      await currentClient(),
    );
    revalidatePath(`/pacientes/${code}`, "layout");
    return { ok: true };
  } catch (e) {
    return docError(e);
  }
}
