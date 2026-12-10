"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import type { FieldValue } from "@/clinical-schema";
import { requirePermission } from "@/server/access";
import { writeAudit } from "@/server/audit/audit";
import { currentClient } from "@/server/auth";
import { userMessage } from "@/server/clinical/actions-support";
import { saveMeta, saveSection, VersionConflictError, type metaPatchSchema } from "@/server/clinical/census";
import { loadAdmission, META_SECTION, type MetaData } from "@/server/clinical/record";
import { prisma } from "@/server/db/client";

// Guardado automático de la ficha por sección (lo usan Ingreso e Internación).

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
    revalidatePath("/hospitalizacion");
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
    revalidatePath("/hospitalizacion");
    return { ok: true, ...(await snapshot(a.id)), discarded: [] };
  } catch (e) {
    return { ok: false, conflict: e instanceof VersionConflictError, error: userMessage(e) };
  }
}

/**
 * Deja en la auditoría que se usó la plantilla de indicaciones al alta (docs/12 PED-18). El texto se
 * guarda por el guardado automático de la sección (con su propia auditoría y validación); esto se
 * llama después y solo audita si lo guardado es el texto de la plantilla (si el guardado falló, no).
 */
export async function auditDischargeTemplateAction(code: string, templateId: string): Promise<void> {
  const session = await requirePermission("editClinical");
  const [a, tpl] = await Promise.all([
    prisma.admission.findUnique({ where: { code } }),
    prisma.indicationTemplate.findUnique({ where: { id: templateId } }),
  ]);
  if (!a || !tpl || tpl.kind !== "discharge") return;
  const saved = (await loadAdmission(prisma, a.id))?.record.values.indications;
  if (saved !== tpl.text) return;
  const client = await currentClient();
  await prisma.$transaction((tx) =>
    writeAudit(tx, {
      userId: session.user.id,
      role: session.user.role,
      action: "record.discharge_template",
      entity: "admission",
      entityId: code,
      ip: client.ip,
      diff: { template: tpl.id, name: tpl.name },
    }),
  );
}
