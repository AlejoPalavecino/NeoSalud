"use server";

import { revalidatePath } from "next/cache";
import type { FieldValue } from "@/clinical-schema";
import { requirePermission } from "@/server/access";
import { auth, currentClient } from "@/server/auth";
import { userMessage } from "@/server/clinical/actions-support";
import { saveMeta, saveSection, VersionConflictError, type metaPatchSchema } from "@/server/clinical/census";
import {
  amendDocument,
  DocumentRuleError,
  generateAdmissionDocument,
  saveDraftBody,
  validateAdmissionDocument,
} from "@/server/clinical/documents";
import { loadAdmission, META_SECTION, type MetaData } from "@/server/clinical/record";
import { prisma } from "@/server/db/client";
import type { z } from "zod";

export type SaveResult =
  | {
      ok: true;
      values: Record<string, FieldValue>;
      versions: Record<string, number>;
      meta: MetaData;
      discarded: { key: string; label: string }[];
    }
  | { ok: false; conflict?: boolean; error: string };

async function snapshot(admissionId: string) {
  const a = (await loadAdmission(prisma, admissionId))!;
  const versions = Object.fromEntries(a.raw.sections.map((s) => [s.section, s.version]));
  const meta = (a.raw.sections.find((s) => s.section === META_SECTION)?.data ?? {}) as MetaData;
  return { values: a.record.values as Record<string, FieldValue>, versions, meta };
}

/** Guarda una sección de la ficha (guardado automático del formulario). */
export async function saveSectionAction(
  code: string,
  sectionId: string,
  data: Record<string, unknown>,
  version: number,
): Promise<SaveResult> {
  const session = await requirePermission("editClinical");
  const a = await prisma.admission.findUnique({ where: { code } });
  if (!a) return { ok: false, error: "Internación inexistente" };
  try {
    const r = await saveSection(
      prisma,
      { userId: session.user.id, role: session.user.role },
      a.id,
      sectionId,
      data,
      version,
      await currentClient(),
    );
    revalidatePath(`/pacientes/${code}`, "layout");
    return {
      ok: true,
      ...(await snapshot(a.id)),
      discarded: r.discarded.map((d) => ({ key: d.key, label: d.label })),
    };
  } catch (e) {
    return { ok: false, conflict: e instanceof VersionConflictError, error: userMessage(e) };
  }
}

/** Guarda diagnósticos, perfil de indicaciones o resultados oficiales registrados. */
export async function saveMetaAction(
  code: string,
  patch: Partial<MetaData>,
  version: number,
): Promise<SaveResult> {
  const session = await requirePermission("editClinical");
  const a = await prisma.admission.findUnique({ where: { code } });
  if (!a) return { ok: false, error: "Internación inexistente" };
  try {
    await saveMeta(
      prisma,
      { userId: session.user.id, role: session.user.role },
      a.id,
      patch as z.input<typeof metaPatchSchema>, // se valida con Zod en saveMeta
      version,
      await currentClient(),
    );
    revalidatePath(`/pacientes/${code}`, "layout");
    return { ok: true, ...(await snapshot(a.id)), discarded: [] };
  } catch (e) {
    return { ok: false, conflict: e instanceof VersionConflictError, error: userMessage(e) };
  }
}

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
