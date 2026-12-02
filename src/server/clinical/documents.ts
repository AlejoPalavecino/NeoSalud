import { createHash } from "node:crypto";
import {
  admissionSnapshot,
  carryOverCompletedFields,
  computeDraftDiff,
  dxMissingSnomed,
  epicrisisSnapshot,
  generateAdmissionDraft,
  generateEpicrisisDraft,
  pendingPlaceholders,
  type Snapshot,
} from "@/clinical-engine/drafts";
import type { ClinicalRecord } from "@/clinical-engine/record";
import type { DocumentKind } from "@/generated/prisma/enums";
import { writeAudit } from "@/server/audit/audit";
import type { AuthService, Client } from "@/server/auth/service";
import { getSettings, listTemplates } from "@/server/config/settings";
import type { Db } from "@/server/db/client";
import type { Actor } from "./census";
import { loadAdmission } from "./record";
import { todayAR } from "./today";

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

const LABEL: Record<DocumentKind, string> = { admission: "El ingreso", epicrisis: "La epicrisis" };

/**
 * Fecha a la que se calcula la epicrisis: la del egreso efectivo o, mientras se prepara el alta, la
 * fecha de egreso cargada (la maqueta usaba hoy hasta firmar). Sin fecha cargada, hoy.
 */
export function epicrisisAsOf(rec: ClinicalRecord, today: string): string {
  const d = rec.values.date;
  return rec.dischargeDate ?? (typeof d === "string" && d ? d : today);
}

/** Texto y foto de los datos (para el aviso de desfasaje) que genera el motor para cada documento. */
async function engineDraft(db: Db, kind: DocumentKind, rec: ClinicalRecord, today: string) {
  if (kind === "epicrisis") {
    const asOf = epicrisisAsOf(rec, today);
    return { body: generateEpicrisisDraft(rec, asOf), snapshot: epicrisisSnapshot(rec, asOf) };
  }
  const [settings, templates] = await Promise.all([getSettings(db), listTemplates(db, true)]);
  return {
    body: generateAdmissionDraft(rec, {
      templates: templates.map((t) => ({ id: t.id, name: t.name, text: t.text })),
      institution: { kaiserVersion: settings.kaiserVersion, eosIncidence: settings.eosIncidence },
    }),
    snapshot: admissionSnapshot(rec),
  };
}

/** Foto actual de los datos que resume cada documento. */
export function currentSnapshot(kind: DocumentKind, rec: ClinicalRecord, today: string): Snapshot {
  return kind === "epicrisis" ? epicrisisSnapshot(rec, epicrisisAsOf(rec, today)) : admissionSnapshot(rec);
}

/** Genera (o regenera) un borrador con el motor, conservando lo completado a mano. */
export async function generateDocument(
  db: Db,
  actor: Actor,
  admissionId: string,
  kind: DocumentKind,
  client: Client,
  today = todayAR(),
) {
  const loaded = await loadAdmission(db, admissionId);
  if (!loaded) throw new DocumentRuleError("Internación inexistente");
  const fresh = await engineDraft(db, kind, loaded.record, today);
  return db.$transaction(async (tx) => {
    const cur = await tx.clinicalDocument.findFirst({
      where: { admissionId, kind, status: { not: "amended" } },
      orderBy: { createdAt: "desc" },
    });
    if (cur?.status === "validated")
      throw new DocumentRuleError(`${LABEL[kind]} está firmado: para cambiarlo, creá una enmienda.`);
    const body = carryOverCompletedFields(cur?.body ?? null, fresh.body);
    const doc = cur
      ? await tx.clinicalDocument.update({
          where: { id: cur.id },
          data: { body, snapshot: fresh.snapshot, version: cur.version + 1 },
        })
      : await tx.clinicalDocument.create({
          data: { admissionId, kind, body, snapshot: fresh.snapshot },
        });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "document.draft_generated",
      entity: "admission",
      entityId: loaded.record.code,
      ip: client.ip,
      diff: { kind, regenerated: Boolean(cur) },
    });
    return doc;
  });
}

export const generateAdmissionDocument = (db: Db, actor: Actor, admissionId: string, client: Client) =>
  generateDocument(db, actor, admissionId, "admission", client);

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
  return signBlockers(db, admissionId, "admission");
}

/** Qué impide firmar un documento ahora (vacío = se puede firmar). */
export async function signBlockers(
  db: Db,
  admissionId: string,
  kind: DocumentKind,
  today = todayAR(),
): Promise<string[]> {
  const loaded = await loadAdmission(db, admissionId);
  const doc = await currentDoc(db, admissionId, kind);
  const name = kind === "admission" ? "el borrador de ingreso" : "la epicrisis";
  if (!loaded || !doc) return [`Generá ${name} antes de validar.`];
  const rec = loaded.record;
  const out: string[] = [];
  if (doc.status !== "draft") out.push(`${LABEL[kind]} ya está firmado.`);
  if (!doc.body.trim()) out.push("El borrador está vacío.");
  if (kind === "epicrisis") {
    // Como la maqueta (epicrisisMissingItems), más la coherencia de la fecha.
    const v = rec.values;
    const date = typeof v.date === "string" ? v.date : null;
    const missing: string[] = [];
    if (!date) missing.push("fecha de egreso");
    if (!v.condition) missing.push("condición al egreso");
    if (missing.length) out.push(`Falta ${missing.join(" y ")}.`);
    if (date) {
      if (date > today) out.push("La fecha de egreso no puede ser posterior a hoy.");
      const start = (v.admitDate as string) || (v.birthDate as string) || null;
      if (start && date < start) out.push("La fecha de egreso es anterior al ingreso o al nacimiento.");
    }
  }
  const pending = pendingPlaceholders(doc.body);
  if (pending.length) out.push(`Completá los espacios _____ de: ${pending.join(", ")}.`);
  if (computeDraftDiff((doc.snapshot as Snapshot | null) ?? null, currentSnapshot(kind, rec, today)).length)
    out.push("El borrador quedó desfasado respecto a los datos. Regeneralo antes de firmar.");
  if (kind === "admission") {
    const noSnomed = dxMissingSnomed(rec);
    if (noSnomed.length)
      out.push(`Falta el código SNOMED CT de: ${noSnomed.join(", ")}. Es obligatorio para validar.`);
  }
  return out;
}

/** Firma del ingreso: pasa a «Hospitalizado». */
export const validateAdmissionDocument = (
  db: Db,
  auth: AuthService,
  actor: Actor,
  admissionId: string,
  credentials: { password: string; code: string },
  client: Client,
) => validateDocument(db, auth, actor, admissionId, "admission", credentials, client);

/**
 * Firma (validación médica): exige contraseña y código 2FA. El ingreso pasa a «Hospitalizado»; la
 * epicrisis cierra la internación (Egresado o Fallecido, fecha de egreso y fin de la estadía en el sector).
 */
export async function validateDocument(
  db: Db,
  auth: AuthService,
  actor: Actor,
  admissionId: string,
  kind: DocumentKind,
  credentials: { password: string; code: string },
  client: Client,
  today = todayAR(),
) {
  const blockers = await signBlockers(db, admissionId, kind, today);
  if (blockers.length) throw new DocumentRuleError(blockers.join(" "));
  if (!(await auth.reauthenticate(actor.userId, credentials.password, credentials.code, client)))
    throw new DocumentRuleError("Contraseña o código incorrectos. La firma no se registró.");
  const loaded = (await loadAdmission(db, admissionId))!;
  return db.$transaction(async (tx) => {
    const doc = await tx.clinicalDocument.findFirstOrThrow({
      where: { admissionId, kind, status: "draft" },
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
    let status = a.status;
    let dischargeDate: string | null = null;
    if (kind === "admission" && a.status === "ingreso_incompleto") status = "hospitalizado";
    if (kind === "epicrisis") {
      dischargeDate = loaded.record.values.date as string;
      status = loaded.record.values.condition === "Fallecido" ? "fallecido" : "egresado";
      const end = new Date(`${dischargeDate}T12:00:00Z`);
      await tx.sectorStay.updateMany({ where: { admissionId, endAt: null }, data: { endAt: end } });
    }
    if (status !== a.status || dischargeDate)
      await tx.admission.update({
        where: { id: admissionId },
        data: {
          status,
          ...(dischargeDate ? { dischargeDate: new Date(`${dischargeDate}T00:00:00Z`) } : {}),
        },
      });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "document.validated",
      entity: "admission",
      entityId: a.code,
      ip: client.ip,
      diff: { kind, sha256: hash, status, ...(dischargeDate ? { dischargeDate } : {}) },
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
