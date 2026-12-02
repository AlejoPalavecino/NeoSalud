import { z } from "zod";
import {
  ALL_SECTIONS,
  isEmpty,
  pruneClosedBranches,
  SECTION_BY_ID,
  sectionSchema,
  type FieldValue,
} from "@/clinical-schema";
import { clinicalContext } from "@/clinical-engine/context";
import { num } from "@/clinical-engine/format";
import type { Role } from "@/generated/prisma/enums";
import { writeAudit } from "@/server/audit/audit";
import type { Client } from "@/server/auth/service";
import type { Db, Tx } from "@/server/db/client";
import { META_SECTION } from "./record";

// Censo e internaciones (docs/10 §2.2 «census»). Cada función: validar → podar → guardar con versión
// → auditar, en una transacción. La autorización la hace quien llama (Server Action con requirePermission).

export type Actor = { userId: string; role: Role };

// ---------------------------------------------------------------------------------------------
// Correlativo NEO-AAAA-NNNNNN: un UPSERT atómico por año (sin saltos ni duplicados en concurrencia).

export async function nextAdmissionCode(tx: Tx, year: number): Promise<string> {
  const rows = await tx.$queryRaw<{ last: number }[]>`
    INSERT INTO "admission_counters" ("year", "last") VALUES (${year}, 1)
    ON CONFLICT ("year") DO UPDATE SET "last" = "admission_counters"."last" + 1
    RETURNING "last"`;
  const n = rows[0]!.last;
  return `NEO-${year}-${String(n).padStart(6, "0")}`;
}

// ---------------------------------------------------------------------------------------------
// Ingreso rápido: solo el nombre es obligatorio (maqueta viewIngresos). Lo demás queda sin responder.

const optionalText = z
  .string()
  .trim()
  .max(200)
  .transform((s) => (s === "" ? null : s))
  .nullable()
  .optional();
const optionalDate = z
  .string()
  .trim()
  .transform((s) => (s === "" ? null : s))
  .pipe(
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida")
      .nullable(),
  )
  .nullable()
  .optional();
const optionalInt = (min: number, max: number, label: string) =>
  z
    .union([z.number(), z.string()])
    .transform((v) => (v === "" ? null : Number(v)))
    .pipe(
      z
        .number()
        .int(`${label}: número entero`)
        .min(min, `${label}: mínimo ${min}`)
        .max(max, `${label}: máximo ${max}`)
        .nullable(),
    )
    .nullable()
    .optional();

export const quickAdmissionSchema = z.object({
  fullName: z.string().trim().min(1, "Ingresá el nombre o «RN de …»").max(200),
  sex: z
    .enum(["F", "M", "I"])
    .nullable()
    .optional()
    .or(z.literal("").transform(() => null)),
  hc: optionalText,
  motherName: optionalText,
  birthDate: optionalDate,
  admitDate: optionalDate,
  sectorId: optionalText,
  gaWeeks: optionalInt(22, 43, "EG semanas"),
  gaDays: optionalInt(0, 6, "EG días"),
  birthWeight: optionalInt(300, 6000, "Peso al nacer"),
});
export type QuickAdmissionInput = z.input<typeof quickAdmissionSchema>;

/** Escribe las copias para listar y filtrar (columnas promovidas) desde los valores de las secciones. */
export async function syncPromoted(tx: Tx, admissionId: string, values: Record<string, FieldValue>) {
  const date = (v: FieldValue | undefined) =>
    typeof v === "string" && v ? new Date(`${v}T00:00:00Z`) : null;
  const int = (v: FieldValue | undefined) => {
    const n = num(v);
    return n === null ? null : Math.round(n);
  };
  const a = await tx.admission.update({
    where: { id: admissionId },
    data: {
      admitDate: date(values.admitDate),
      gaWeeks: int(values.gaWeeks),
      gaDays: int(values.gaDays),
      birthWeight: int(values.birthWeight),
    },
  });
  await tx.patient.update({
    where: { id: a.patientId },
    data: {
      hc: (values.hc as string) ?? null,
      sex: (values.sex as string) ?? null,
      birthDate: date(values.birthDate),
      motherName: (values.motherName as string) ?? null,
      motherDni: (values.motherDni as string) ?? null,
    },
  });
}

/** Reparte valores por sección del esquema. */
function splitBySection(values: Record<string, FieldValue>): Map<string, Record<string, FieldValue>> {
  const out = new Map<string, Record<string, FieldValue>>();
  for (const s of ALL_SECTIONS)
    for (const f of s.fields)
      if (!isEmpty(values[f.key])) {
        const bucket = out.get(s.id) ?? {};
        bucket[f.key] = values[f.key]!;
        out.set(s.id, bucket);
      }
  return out;
}

export async function createQuickAdmission(
  db: Db,
  actor: Actor,
  input: QuickAdmissionInput,
  client: Client,
  now: Date = new Date(),
): Promise<{ id: string; code: string }> {
  const data = quickAdmissionSchema.parse(input);
  const values: Record<string, FieldValue> = {};
  for (const k of [
    "sex",
    "hc",
    "motherName",
    "birthDate",
    "admitDate",
    "gaWeeks",
    "gaDays",
    "birthWeight",
  ] as const)
    if (data[k] !== null && data[k] !== undefined) values[k] = data[k] as FieldValue;

  return db.$transaction(async (tx) => {
    if (data.sectorId) {
      const sector = await tx.sector.findFirst({ where: { id: data.sectorId, active: true } });
      if (!sector) throw new Error("Sector inexistente o inactivo");
    }
    const code = await nextAdmissionCode(tx, now.getUTCFullYear());
    const patient = await tx.patient.create({ data: { fullName: data.fullName } });
    const admission = await tx.admission.create({
      data: { code, patientId: patient.id, sectorId: data.sectorId ?? null, createdById: actor.userId },
    });
    for (const [section, sectionData] of splitBySection(values))
      await tx.recordSection.create({
        data: { admissionId: admission.id, section, data: sectionData, updatedById: actor.userId },
      });
    await tx.recordSection.create({
      data: { admissionId: admission.id, section: META_SECTION, data: {}, updatedById: actor.userId },
    });
    if (data.sectorId)
      await tx.sectorStay.create({
        data: { admissionId: admission.id, sectorId: data.sectorId, byUserId: actor.userId, startAt: now },
      });
    await syncPromoted(tx, admission.id, values);
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "admission.create",
      entity: "admission",
      entityId: code,
      ip: client.ip,
      diff: { fullName: data.fullName, ...values, sectorId: data.sectorId ?? null },
    });
    return { id: admission.id, code };
  });
}

// ---------------------------------------------------------------------------------------------
// Guardado de una sección con control de versión y poda de ramas en TODA la ficha.

export class VersionConflictError extends Error {
  constructor(
    public section: string,
    public current: number,
  ) {
    super(
      `Otra persona guardó «${section}» antes (versión ${current}). Revisá los cambios y volvé a guardar.`,
    );
    this.name = "VersionConflictError";
  }
}

export async function saveSection(
  db: Db,
  actor: Actor,
  admissionId: string,
  sectionId: string,
  input: Record<string, unknown>,
  expectedVersion: number,
  client: Client,
) {
  const section = SECTION_BY_ID.get(sectionId);
  if (!section) throw new Error(`Sección inexistente: ${sectionId}`);
  // Vacíos del formulario ("" o undefined) → sin dato.
  const cleaned = Object.fromEntries(
    Object.entries(input).map(([k, v]) => [k, v === "" || v === undefined ? null : v]),
  );
  const parsed = sectionSchema(section).parse(cleaned);

  return db.$transaction(async (tx) => {
    const rows = await tx.recordSection.findMany({ where: { admissionId } });
    const current = rows.find((r) => r.section === sectionId);
    const currentVersion = current?.version ?? 0;
    if (currentVersion !== expectedVersion) throw new VersionConflictError(section.title, currentVersion);

    const before: Record<string, FieldValue> = {};
    for (const r of rows)
      if (r.section !== META_SECTION) Object.assign(before, r.data as Record<string, FieldValue>);
    const merged: Record<string, FieldValue> = { ...before };
    for (const f of section.fields) {
      const v = parsed[f.key];
      if (v === null || v === undefined) delete merged[f.key];
      else merged[f.key] = v;
    }
    const { values, discarded } = pruneClosedBranches(merged, clinicalContext(merged));

    // Escribe la sección guardada y cualquier otra que la poda haya cambiado.
    const nextBySection = splitBySection(values);
    const changed: string[] = [];
    for (const s of ALL_SECTIONS) {
      const prev =
        (rows.find((r) => r.section === s.id)?.data as Record<string, FieldValue> | undefined) ?? {};
      const next = nextBySection.get(s.id) ?? {};
      if (s.id !== sectionId && JSON.stringify(prev) === JSON.stringify(next)) continue;
      changed.push(s.id);
      const existing = rows.find((r) => r.section === s.id);
      if (existing) {
        const { count } = await tx.recordSection.updateMany({
          where: { admissionId, section: s.id, version: existing.version },
          data: { data: next, version: existing.version + 1, updatedById: actor.userId },
        });
        if (!count) throw new VersionConflictError(s.title, existing.version + 1);
      } else {
        await tx.recordSection.create({
          data: { admissionId, section: s.id, data: next, updatedById: actor.userId },
        });
      }
    }
    await syncPromoted(tx, admissionId, values);

    const diff: Record<string, { from: FieldValue; to: FieldValue }> = {};
    for (const k of new Set([...Object.keys(before), ...Object.keys(values)]))
      if (JSON.stringify(before[k] ?? null) !== JSON.stringify(values[k] ?? null))
        diff[k] = { from: before[k] ?? null, to: values[k] ?? null };
    const admission = await tx.admission.findUniqueOrThrow({ where: { id: admissionId } });
    if (Object.keys(diff).length)
      await writeAudit(tx, {
        userId: actor.userId,
        role: actor.role,
        action: "record.section_saved",
        entity: "admission",
        entityId: admission.code,
        ip: client.ip,
        diff: {
          section: sectionId,
          changes: diff,
          discarded: discarded.map((d) => ({ key: d.key, value: d.value })),
        },
      });
    const saved = await tx.recordSection.findUnique({
      where: { admissionId_section: { admissionId, section: sectionId } },
    });
    return { version: saved?.version ?? 0, discarded, changedSections: changed };
  });
}

// ---------------------------------------------------------------------------------------------
// Pase de sector (maqueta: «Cambiar de sector», auditado como «Pase interno de sector»).

export async function changeSector(
  db: Db,
  actor: Actor,
  admissionId: string,
  sectorId: string,
  reason: string | null,
  client: Client,
  now: Date = new Date(),
) {
  return db.$transaction(async (tx) => {
    const a = await tx.admission.findUniqueOrThrow({ where: { id: admissionId } });
    if (a.status !== "hospitalizado" && a.status !== "ingreso_incompleto")
      throw new Error("Solo se cambia de sector a un paciente internado");
    if (a.sectorId === sectorId) return;
    const sector = await tx.sector.findFirst({ where: { id: sectorId, active: true } });
    if (!sector) throw new Error("Sector inexistente o inactivo");
    await tx.sectorStay.updateMany({ where: { admissionId, endAt: null }, data: { endAt: now } });
    await tx.sectorStay.create({
      data: { admissionId, sectorId, reason, byUserId: actor.userId, startAt: now },
    });
    await tx.admission.update({ where: { id: admissionId }, data: { sectorId } });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "admission.sector_changed",
      entity: "admission",
      entityId: a.code,
      ip: client.ip,
      diff: { from: a.sectorId, to: sectorId, reason },
    });
  });
}
