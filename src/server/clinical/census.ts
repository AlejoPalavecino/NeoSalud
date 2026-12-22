import { z } from "zod";
import {
  ALL_SECTIONS,
  FIELD_BY_KEY,
  isEmpty,
  isLegacyValue,
  pruneClosedBranches,
  SECTION_BY_ID,
  sectionSchema,
  type FieldValue,
} from "@/clinical-schema";
import { clinicalContext, timelineContext } from "@/clinical-engine/context";
import { ISOLATION_TYPES, levelMoveKind } from "@/clinical-engine/care-levels";
import { num } from "@/clinical-engine/format";
import type { Prisma } from "@/generated/prisma/client";
import type { Role } from "@/generated/prisma/enums";
import { writeAudit } from "@/server/audit/audit";
import type { Client } from "@/server/auth/service";
import type { Db, Tx } from "@/server/db/client";
import { arDate, isoDate, META_SECTION, neuroStudies } from "./record";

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

/** Igualdad de datos de una sección sin depender del orden de las claves (jsonb las reordena). */
function sameData(a: Record<string, FieldValue>, b: Record<string, FieldValue>): boolean {
  const ka = Object.keys(a);
  return (
    ka.length === Object.keys(b).length &&
    ka.every((k) => k in b && JSON.stringify(a[k]) === JSON.stringify(b[k]))
  );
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
    const created = await insertAdmission(tx, actor, {
      fullName: data.fullName,
      sectorId: data.sectorId ?? null,
      values,
      startAt: data.admitDate ? dateAt(data.admitDate) : now,
      now,
    });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "admission.create",
      entity: "admission",
      entityId: created.code,
      ip: client.ip,
      diff: { fullName: data.fullName, ...values, sectorId: data.sectorId ?? null },
    });
    return created;
  });
}

/**
 * Crea paciente, internación, secciones con los valores dados, «_meta» y el primer período en el nivel.
 * Lo usan el ingreso rápido y «Internar» desde Recepciones; la auditoría la escribe quien llama.
 */
export async function insertAdmission(
  tx: Tx,
  actor: Actor,
  input: {
    fullName: string;
    sectorId: string | null;
    values: Record<string, FieldValue>;
    meta?: Record<string, unknown>;
    startAt: Date;
    now: Date;
  },
): Promise<{ id: string; code: string }> {
  const { fullName, sectorId, values } = input;
  if (sectorId) {
    const sector = await tx.sector.findFirst({ where: { id: sectorId, active: true } });
    if (!sector) throw new Error("Nivel de cuidados inexistente o inactivo");
  }
  const code = await nextAdmissionCode(tx, input.now.getUTCFullYear());
  const patient = await tx.patient.create({ data: { fullName } });
  const admission = await tx.admission.create({
    data: { code, patientId: patient.id, sectorId, createdById: actor.userId },
  });
  for (const [section, sectionData] of splitBySection(values))
    await tx.recordSection.create({
      data: { admissionId: admission.id, section, data: sectionData, updatedById: actor.userId },
    });
  await tx.recordSection.create({
    data: {
      admissionId: admission.id,
      section: META_SECTION,
      data: (input.meta ?? {}) as object,
      updatedById: actor.userId,
    },
  });
  if (sectorId)
    await tx.sectorStay.create({
      data: {
        admissionId: admission.id,
        sectorId,
        byUserId: actor.userId,
        reason: "Ingreso",
        startAt: input.startAt,
      },
    });
  await syncPromoted(tx, admission.id, values);
  return { id: admission.id, code };
}

// ---------------------------------------------------------------------------------------------
// Guardado de una sección con control de versión y poda de ramas en TODA la ficha.

/** Regla clínica o de negocio incumplida: el mensaje se muestra tal cual a quien carga. */
export class ClinicalRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ClinicalRuleError";
  }
}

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
      if (!r.section.startsWith("_")) Object.assign(before, r.data as Record<string, FieldValue>);
    // Una opción discontinuada se conserva si ya estaba cargada, pero no se elige de nuevo (docs/13 D24).
    for (const f of section.fields)
      if (isLegacyValue(f, parsed[f.key]) && before[f.key] !== parsed[f.key])
        throw new ClinicalRuleError(
          `«${f.label}»: «${parsed[f.key]}» ya no se ofrece; elegí una opción de la lista.`,
        );
    const merged: Record<string, FieldValue> = { ...before };
    for (const f of section.fields) {
      const v = parsed[f.key];
      if (v === null || v === undefined) delete merged[f.key];
      else merged[f.key] = v;
    }
    // La dilatación ventricular depende de que haya ecografía, RMN o TAC (docs/12 D20).
    const studies = await neuroStudies(tx, admissionId);
    const { values, discarded } = pruneClosedBranches(merged, {
      ...clinicalContext(merged),
      ...timelineContext({ neuroimg: studies }),
    });

    // Dato único: lo tomado de Recepciones se carga una sola vez y no se edita en la ficha.
    const meta = rows.find((r) => r.section === META_SECTION)?.data as
      { fromReception?: { code: string; keys: string[] } } | undefined;
    const fromRec = meta?.fromReception;
    if (fromRec) {
      const touched = fromRec.keys.filter(
        (k) => JSON.stringify(before[k] ?? null) !== JSON.stringify(values[k] ?? null),
      );
      if (touched.length)
        throw new ClinicalRuleError(
          `${touched.map((k) => `«${FIELD_BY_KEY.get(k)?.label ?? k}»`).join(", ")}: se tomó de Recepciones (${fromRec.code}) y no se edita en la ficha.`,
        );
    }

    // Escribe la sección guardada y cualquier otra que la poda haya cambiado.
    const nextBySection = splitBySection(values);
    const changed: string[] = [];
    for (const s of ALL_SECTIONS) {
      const prev =
        (rows.find((r) => r.section === s.id)?.data as Record<string, FieldValue> | undefined) ?? {};
      const next = nextBySection.get(s.id) ?? {};
      if (s.id !== sectionId && sameData(prev, next)) continue;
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
// Cambio de nivel de cuidados (maqueta: «Cambiar nivel de cuidados»): fecha y motivo obligatorio. Cierra
// el período abierto y abre otro; queda en el recorrido y en auditoría como escalada o descenso.

/** Instante que representa una fecha elegida (mediodía de Argentina: la fecha no cambia con el huso). */
export const dateAt = (date: string) => new Date(`${date}T12:00:00-03:00`);

const levelChangeInput = z.object({
  level: z.string().trim().min(1, "Elegí el nivel de cuidados"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida"),
  reason: z.string().trim().min(1, "Escribí el motivo del cambio de nivel").max(500),
});

export async function changeCareLevel(
  db: Db,
  actor: Actor,
  admissionId: string,
  input: { level: string; date: string; reason: string },
  client: Client,
  now: Date = new Date(),
) {
  const data = levelChangeInput.parse(input);
  const today = arDate(now);
  if (data.date > today) throw new Error("La fecha del cambio no puede ser futura");
  return db.$transaction(async (tx) => {
    const a = await tx.admission.findUniqueOrThrow({ where: { id: admissionId } });
    if (a.status !== "hospitalizado" && a.status !== "ingreso_incompleto")
      throw new Error("Solo se cambia el nivel de cuidados de un paciente internado");
    if (a.sectorId === data.level) throw new Error("El paciente ya está en ese nivel de cuidados");
    const levels = await tx.sector.findMany({ where: { active: true } });
    const to = levels.find((l) => l.id === data.level);
    if (!to) throw new Error("Nivel de cuidados inexistente o inactivo");
    const open = await tx.sectorStay.findFirst({
      where: { admissionId, endAt: null },
      orderBy: { startAt: "desc" },
    });
    if (open && data.date < arDate(open.startAt))
      throw new Error("La fecha del cambio no puede ser anterior al último cambio de nivel");
    let startAt = data.date === today ? now : dateAt(data.date);
    if (open && startAt <= open.startAt) startAt = new Date(open.startAt.getTime() + 1000);
    await tx.sectorStay.updateMany({ where: { admissionId, endAt: null }, data: { endAt: startAt } });
    await tx.sectorStay.create({
      data: { admissionId, sectorId: to.id, reason: data.reason, byUserId: actor.userId, startAt },
    });
    await tx.admission.update({ where: { id: admissionId }, data: { sectorId: to.id } });
    const kind = levelMoveKind(a.sectorId, to.id, levels);
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "admission.care_level_changed",
      entity: "admission",
      entityId: a.code,
      ip: client.ip,
      diff: { from: a.sectorId, to: to.id, kind, date: data.date, reason: data.reason },
    });
    return { kind };
  });
}

// ---------------------------------------------------------------------------------------------
// Aislamiento (transversal al nivel): precauciones combinables, motivo o germen y fecha de inicio;
// o suspensión.

const isolationInput = z.discriminatedUnion("active", [
  z.object({
    active: z.literal(true),
    types: z
      .array(z.enum(ISOLATION_TYPES, { message: "Precaución de aislamiento inválida" }))
      .min(1, "Marcá al menos una precaución")
      // Sin repetidas y en el orden de la lista (Contacto + Gotas, nunca Gotas + Contacto).
      .transform((ts) => ISOLATION_TYPES.filter((t) => ts.includes(t))),
    reason: z.string().trim().max(300).optional().default(""),
    since: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida"),
  }),
  z.object({ active: z.literal(false) }),
]);

export async function setIsolation(
  db: Db,
  actor: Actor,
  admissionId: string,
  input: z.input<typeof isolationInput>,
  client: Client,
  now: Date = new Date(),
) {
  const data = isolationInput.parse(input);
  if (data.active && data.since > arDate(now)) throw new Error("La fecha de inicio no puede ser futura");
  return db.$transaction(async (tx) => {
    const a = await tx.admission.findUniqueOrThrow({ where: { id: admissionId } });
    if (a.status !== "hospitalizado" && a.status !== "ingreso_incompleto")
      throw new Error("El aislamiento se indica a un paciente internado");
    const before = {
      active: a.isolationActive,
      types: a.isolationTypes,
      reason: a.isolationReason,
      since: isoDate(a.isolationSince),
    };
    const after = data.active
      ? { active: true, types: data.types as string[], reason: data.reason || null, since: data.since }
      : { active: false, types: [] as string[], reason: null, since: null };
    if (!before.active && !after.active) return;
    await tx.admission.update({
      where: { id: admissionId },
      data: {
        isolationActive: after.active,
        isolationTypes: after.types,
        isolationReason: after.reason,
        isolationSince: after.since ? new Date(`${after.since}T00:00:00Z`) : null,
      },
    });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: after.active ? "admission.isolation_set" : "admission.isolation_ended",
      entity: "admission",
      entityId: a.code,
      ip: client.ip,
      diff: { from: before, to: after },
    });
  });
}

// ---------------------------------------------------------------------------------------------
// Sección «_meta»: diagnósticos, modelo y complementos de indicaciones y resultados oficiales.

const snomedCode = z.string().regex(/^\d{6,18}$/, "Código SNOMED CT inválido (solo números, 6 a 18 dígitos)");
const officialScore = z
  .string()
  .trim()
  .transform((s) => s.replace(",", "."))
  .refine((s) => s === "" || (Number.isFinite(Number(s)) && Number(s) >= 0), "Resultado inválido")
  .transform((s) => (s === "" ? null : s))
  .nullable();

export const metaPatchSchema = z
  .object({
    diagnoses: z.array(z.string().max(40)).max(30),
    dischargeDiagnoses: z.array(z.string().max(40)).max(30),
    dxSnomed: z.record(z.string(), snomedCode),
    dxCustom: z.record(z.string(), z.object({ term: z.string().trim().min(3).max(200) })),
    indicationProfile: z.string().max(60).nullable(),
    indicationAddons: z
      .array(z.string().max(60))
      .max(10)
      .transform((ids) => [...new Set(ids)]),
    /** Bloque de «Respiratorio» elegido a mano (docs/13 D25); null = el de la modalidad actual. */
    indicationRespBlock: z.string().max(60).nullable(),
    kaiserOfficial: officialScore,
    neocosurMort: officialScore.refine((s) => s === null || Number(s) <= 1, "El score va de 0 a 1"),
    neocosurHic: officialScore.refine((s) => s === null || Number(s) <= 1, "El score va de 0 a 1"),
    coverage: z.object({
      resp: z.enum(["completa", "incompleta"]).nullable().optional(),
      nutr: z.enum(["completa", "incompleta"]).nullable().optional(),
      iaas: z.enum(["completa", "incompleta"]).nullable().optional(),
    }),
  })
  .partial()
  .strict();

export async function saveMeta(
  db: Db,
  actor: Actor,
  admissionId: string,
  patch: z.input<typeof metaPatchSchema>,
  expectedVersion: number,
  client: Client,
) {
  const data = metaPatchSchema.parse(patch);
  if (data.diagnoses) {
    // Diagnósticos solo SNOMED CT: «SCT:<código>» y su término.
    for (const c of data.diagnoses) if (c.startsWith("SCT:")) snomedCode.parse(c.slice(4));
  }
  return db.$transaction(async (tx) => {
    // El modelo tiene que ser un modelo base activo; los complementos, complementos activos, y el
    // bloque respiratorio, un bloque «resp-block» activo.
    if (data.indicationProfile || data.indicationAddons?.length || data.indicationRespBlock) {
      const tpls = await tx.indicationTemplate.findMany({ where: { active: true } });
      const kindOf = (id: string) => tpls.find((t) => t.id === id)?.kind;
      if (data.indicationProfile && kindOf(data.indicationProfile) !== "base")
        throw new z.ZodError([
          {
            code: "custom",
            path: ["indicationProfile"],
            message: "Modelo de indicaciones inexistente",
            input: data.indicationProfile,
          },
        ]);
      const bad = (data.indicationAddons ?? []).filter((id) => kindOf(id) !== "addon");
      if (bad.length)
        throw new z.ZodError([
          {
            code: "custom",
            path: ["indicationAddons"],
            message: "Complemento de indicaciones inexistente",
            input: bad,
          },
        ]);
      if (data.indicationRespBlock && kindOf(data.indicationRespBlock) !== "resp-block")
        throw new z.ZodError([
          {
            code: "custom",
            path: ["indicationRespBlock"],
            message: "Bloque respiratorio inexistente",
            input: data.indicationRespBlock,
          },
        ]);
    }
    const row = await tx.recordSection.findUnique({
      where: { admissionId_section: { admissionId, section: META_SECTION } },
    });
    const current = row?.version ?? 0;
    if (current !== expectedVersion) throw new VersionConflictError("Diagnósticos e indicaciones", current);
    const before = (row?.data ?? {}) as Record<string, unknown>;
    const next = {
      ...before,
      ...data,
      coverage: { ...((before.coverage as object) ?? {}), ...(data.coverage ?? {}) },
    } as Record<string, unknown> & typeof data;
    // Sin «Respiratorio» entre los complementos, el bloque elegido para él se descarta (docs/13 D25).
    let pruned = false;
    if (next.indicationRespBlock) {
      const addons = (next.indicationAddons as string[] | undefined) ?? [];
      const resp = await tx.indicationTemplate.findMany({
        where: { requires: "respSupport" },
        select: { id: true },
      });
      if (!addons.some((id) => resp.some((t) => t.id === id))) {
        next.indicationRespBlock = null;
        pruned = true;
      }
    }
    if (row)
      await tx.recordSection.update({
        where: { admissionId_section: { admissionId, section: META_SECTION } },
        data: { data: next as Prisma.InputJsonObject, version: current + 1, updatedById: actor.userId },
      });
    else
      await tx.recordSection.create({
        data: {
          admissionId,
          section: META_SECTION,
          data: next as Prisma.InputJsonObject,
          updatedById: actor.userId,
        },
      });
    const a = await tx.admission.findUniqueOrThrow({ where: { id: admissionId } });
    const changes = Object.fromEntries(
      [...Object.keys(data), ...(pruned && !("indicationRespBlock" in data) ? ["indicationRespBlock"] : [])]
        .filter(
          (k) => JSON.stringify(before[k] ?? null) !== JSON.stringify(next[k as keyof typeof next] ?? null),
        )
        .map((k) => [k, { from: before[k] ?? null, to: next[k as keyof typeof next] ?? null }]),
    );
    if (Object.keys(changes).length)
      await writeAudit(tx, {
        userId: actor.userId,
        role: actor.role,
        action: "record.meta_saved",
        entity: "admission",
        entityId: a.code,
        ip: client.ip,
        diff: changes,
      });
    return { version: current + 1, meta: next };
  });
}
