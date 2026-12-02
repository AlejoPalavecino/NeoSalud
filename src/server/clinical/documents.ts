import { createHash } from "node:crypto";
import {
  admissionSnapshot,
  carryOverCompletedFields,
  computeDraftDiff,
  dxMissingSnomed,
  generateAdmissionDraft,
  pendingPlaceholders,
  type Snapshot,
} from "@/clinical-engine/drafts";
import type { DocumentKind } from "@/generated/prisma/enums";
import { writeAudit } from "@/server/audit/audit";
import type { AuthService, Client } from "@/server/auth/service";
import { getSettings, listTemplates } from "@/server/config/settings";
import type { Db } from "@/server/db/client";
import type { Actor } from "./census";
import { loadAdmission } from "./record";

// Borradores, firma y enmiendas (docs/10 §3, RF-07, RF-08). Un documento validado no se modifica
// (trigger en la base): se enmienda con una fila nueva que apunta a la anterior.

export class DocumentRuleError extends Error {}

export const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

async function currentDoc(db: Db, admissionId: string, kind: DocumentKind) {
  return db.clinicalDocument.findFirst({
    where: { admissionId, kind, status: { not: "amended" } },
    orderBy: { createdAt: "desc" },
  });
}

/** Genera (o regenera) el borrador de ingreso con el motor, conservando lo completado a mano. */
export async function generateAdmissionDocument(db: Db, actor: Actor, admissionId: string, client: Client) {
  const loaded = await loadAdmission(db, admissionId);
  if (!loaded) throw new DocumentRuleError("Internación inexistente");
  const [settings, templates] = await Promise.all([getSettings(db), listTemplates(db, true)]);
  const fresh = generateAdmissionDraft(loaded.record, {
    templates: templates.map((t) => ({ id: t.id, name: t.name, text: t.text })),
    institution: { kaiserVersion: settings.kaiserVersion, eosIncidence: settings.eosIncidence },
  });
  const snapshot = admissionSnapshot(loaded.record);
  return db.$transaction(async (tx) => {
    const cur = await tx.clinicalDocument.findFirst({
      where: { admissionId, kind: "admission", status: { not: "amended" } },
      orderBy: { createdAt: "desc" },
    });
    if (cur?.status === "validated")
      throw new DocumentRuleError("El ingreso está firmado: para cambiarlo, creá una enmienda.");
    const body = carryOverCompletedFields(cur?.body ?? null, fresh);
    const doc = cur
      ? await tx.clinicalDocument.update({
          where: { id: cur.id },
          data: { body, snapshot, version: cur.version + 1 },
        })
      : await tx.clinicalDocument.create({ data: { admissionId, kind: "admission", body, snapshot } });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "document.draft_generated",
      entity: "admission",
      entityId: loaded.record.code,
      ip: client.ip,
      diff: { kind: "admission", regenerated: Boolean(cur) },
    });
    return doc;
  });
}

/** Guarda el texto editado del borrador (con versión: conflicto si otra persona lo cambió). */
export async function saveDraftBody(
  db: Db,
  actor: Actor,
  docId: string,
  body: string,
  expectedVersion: number,
  client: Client,
) {
  if (body.length > 60_000) throw new DocumentRuleError("El texto es demasiado largo.");
  return db.$transaction(async (tx) => {
    const d = await tx.clinicalDocument.findUniqueOrThrow({
      where: { id: docId },
      include: { admission: true },
    });
    if (d.status !== "draft") throw new DocumentRuleError("Solo se edita un borrador.");
    if (d.version !== expectedVersion)
      throw new DocumentRuleError("Otra persona editó el borrador. Recargá para ver su versión.");
    const doc = await tx.clinicalDocument.update({
      where: { id: docId },
      data: { body, version: d.version + 1 },
    });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "document.draft_saved",
      entity: "admission",
      entityId: d.admission.code,
      ip: client.ip,
      diff: { kind: d.kind, length: body.length },
    });
    return doc;
  });
}

/** Qué impide firmar el ingreso ahora (vacío = se puede firmar). */
export async function admissionSignBlockers(db: Db, admissionId: string): Promise<string[]> {
  const loaded = await loadAdmission(db, admissionId);
  const doc = await currentDoc(db, admissionId, "admission");
  if (!loaded || !doc) return ["Generá el borrador de ingreso antes de validar."];
  const out: string[] = [];
  if (doc.status !== "draft") out.push("El ingreso ya está firmado.");
  if (!doc.body.trim()) out.push("El borrador está vacío.");
  const pending = pendingPlaceholders(doc.body);
  if (pending.length) out.push(`Completá los espacios _____ de: ${pending.join(", ")}.`);
  if (computeDraftDiff((doc.snapshot as Snapshot | null) ?? null, admissionSnapshot(loaded.record)).length)
    out.push("El borrador quedó desfasado respecto a los datos. Regeneralo antes de firmar.");
  const noSnomed = dxMissingSnomed(loaded.record);
  if (noSnomed.length)
    out.push(`Falta el código SNOMED CT de: ${noSnomed.join(", ")}. Es obligatorio para validar.`);
  return out;
}

/** Firma (validación médica): exige contraseña y código 2FA. Pasa el ingreso a «Hospitalizado». */
export async function validateAdmissionDocument(
  db: Db,
  auth: AuthService,
  actor: Actor,
  admissionId: string,
  credentials: { password: string; code: string },
  client: Client,
) {
  const blockers = await admissionSignBlockers(db, admissionId);
  if (blockers.length) throw new DocumentRuleError(blockers.join(" "));
  if (!(await auth.reauthenticate(actor.userId, credentials.password, credentials.code, client)))
    throw new DocumentRuleError("Contraseña o código incorrectos. La firma no se registró.");
  return db.$transaction(async (tx) => {
    const doc = await tx.clinicalDocument.findFirstOrThrow({
      where: { admissionId, kind: "admission", status: "draft" },
      orderBy: { createdAt: "desc" },
    });
    const hash = sha256(doc.body);
    const signed = await tx.clinicalDocument.update({
      where: { id: doc.id },
      data: {
        status: "validated",
        validatedById: actor.userId,
        validatedAt: new Date(),
        contentSha256: hash,
      },
    });
    const a = await tx.admission.findUniqueOrThrow({ where: { id: admissionId } });
    if (a.status === "ingreso_incompleto")
      await tx.admission.update({ where: { id: admissionId }, data: { status: "hospitalizado" } });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "document.validated",
      entity: "admission",
      entityId: a.code,
      ip: client.ip,
      diff: {
        kind: "admission",
        sha256: hash,
        status: a.status === "ingreso_incompleto" ? "hospitalizado" : a.status,
      },
    });
    return signed;
  });
}

/** Enmienda: conserva el firmado (pasa a «enmendado») y abre un borrador nuevo con motivo. */
export async function amendDocument(
  db: Db,
  actor: Actor,
  admissionId: string,
  kind: DocumentKind,
  reason: string,
  client: Client,
) {
  const why = reason.trim();
  if (why.length < 5) throw new DocumentRuleError("Indicá el motivo de la enmienda.");
  return db.$transaction(async (tx) => {
    const signed = await tx.clinicalDocument.findFirst({
      where: { admissionId, kind, status: "validated" },
      orderBy: { createdAt: "desc" },
    });
    if (!signed) throw new DocumentRuleError("No hay un documento firmado para enmendar.");
    await tx.clinicalDocument.update({ where: { id: signed.id }, data: { status: "amended" } });
    const draft = await tx.clinicalDocument.create({
      data: {
        admissionId,
        kind,
        body: signed.body,
        snapshot: signed.snapshot ?? undefined,
        supersedesId: signed.id,
        amendReason: why,
      },
    });
    const a = await tx.admission.findUniqueOrThrow({ where: { id: admissionId } });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "document.amended",
      entity: "admission",
      entityId: a.code,
      ip: client.ip,
      diff: { kind, reason: why, supersedes: signed.id },
    });
    return draft;
  });
}

/** Historial de un documento: versiones firmadas y enmendadas, con firmante. */
export async function documentHistory(db: Db, admissionId: string, kind: DocumentKind) {
  const docs = await db.clinicalDocument.findMany({
    where: { admissionId, kind },
    orderBy: { createdAt: "asc" },
  });
  const users = await db.user.findMany({
    where: { id: { in: docs.map((d) => d.validatedById).filter((x): x is string => Boolean(x)) } },
    select: { id: true, fullName: true, license: true },
  });
  return docs.map((d) => ({
    id: d.id,
    status: d.status,
    version: d.version,
    body: d.body,
    snapshot: (d.snapshot as Snapshot | null) ?? null,
    validatedAt: d.validatedAt,
    validatedBy: users.find((u) => u.id === d.validatedById) ?? null,
    contentSha256: d.contentSha256,
    amendReason: d.amendReason,
    supersedesId: d.supersedesId,
    createdAt: d.createdAt,
  }));
}
