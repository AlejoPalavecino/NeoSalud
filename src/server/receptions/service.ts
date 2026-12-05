import { z } from "zod";
import {
  FIELD_BY_KEY,
  isEmpty,
  pruneClosedBranches,
  SECTION_BY_ID,
  sectionSchema,
  type FieldValue,
} from "@/clinical-schema";
import {
  ADMITTING_DESTINATION,
  REC_DESTINATIONS,
  REC_KEYS,
  REC_PATIENT_KEYS,
  RECEPTION_FIELD_KEYS,
  receptionPatientName,
} from "@/clinical-engine/receptions";
import { writeAudit } from "@/server/audit/audit";
import type { Client } from "@/server/auth/service";
import { ClinicalRuleError, dateAt, insertAdmission, type Actor } from "@/server/clinical/census";
import { arDate, isoDate, type FromReception } from "@/server/clinical/record";
import type { Db, Tx } from "@/server/db/client";

// Recepciones (docs/11 PED-05; maqueta viewRecepciones). Libro de nacimientos: cada recién nacido
// recibido en sala de partos, se interne o no. Orden fijo: (autoriza quien llama) → validar con el
// esquema de la ficha → podar ramas cerradas → guardar con versión → auditar. «Internar» crea la
// internación con estos datos, que quedan «tomados de Recepciones» (dato único).

export type ReceptionRow = {
  id: string;
  code: string;
  birthDate: string;
  birthTime: string | null;
  values: Record<string, FieldValue>;
  destination: string;
  levelId: string | null;
  levelName: string | null;
  receivedBy: string | null;
  source: "formulario" | "foto";
  admission: { id: string; code: string } | null;
};

export async function listReceptions(db: Db): Promise<ReceptionRow[]> {
  const rows = await db.reception.findMany({
    orderBy: [{ birthDate: "desc" }, { birthTime: { sort: "desc", nulls: "last" } }, { code: "desc" }],
    include: { level: true, admission: { select: { id: true, code: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    birthDate: isoDate(r.birthDate)!,
    birthTime: r.birthTime,
    values: r.data as Record<string, FieldValue>,
    destination: r.destination,
    levelId: r.levelId,
    levelName: r.level?.name ?? null,
    receivedBy: r.receivedBy,
    source: r.source === "foto" ? "foto" : "formulario",
    admission: r.admission,
  }));
}

// ---------------------------------------------------------------------------------------------
// Correlativo REC-AAAA-NNNN: UPSERT atómico por año, como las internaciones.

async function nextReceptionCode(tx: Tx, year: number): Promise<string> {
  const rows = await tx.$queryRaw<{ last: number }[]>`
    INSERT INTO "reception_counters" ("year", "last") VALUES (${year}, 1)
    ON CONFLICT ("year") DO UPDATE SET "last" = "reception_counters"."last" + 1
    RETURNING "last"`;
  return `REC-${year}-${String(rows[0]!.last).padStart(4, "0")}`;
}

const blankToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);

const receptionInput = z.object({
  birthDate: z
    .string({ error: "La fecha de nacimiento es obligatoria" })
    .regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha de nacimiento es obligatoria"),
  birthTime: z.preprocess(
    blankToNull,
    z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida")
      .nullable()
      .optional(),
  ),
  destination: z.enum(REC_DESTINATIONS, { error: "Elegí el destino del recién nacido" }),
  levelId: z.preprocess(blankToNull, z.string().max(20).nullable().optional()),
  receivedBy: z.preprocess(blankToNull, z.string().trim().max(120).nullable().optional()),
  source: z.enum(["formulario", "foto"]).default("formulario"),
  values: z.record(z.string(), z.unknown()).default({}),
});
export type ReceptionInput = z.input<typeof receptionInput>;

/** Valida los campos de la recepción con el esquema de la ficha (mismas opciones y rangos). */
function parseReceptionValues(raw: Record<string, unknown>): Record<string, FieldValue> {
  const unknown = Object.keys(raw).filter((k) => !RECEPTION_FIELD_KEYS.includes(k));
  if (unknown.length) throw new ClinicalRuleError(`Campo ajeno a la recepción: ${unknown.join(", ")}`);
  const bySection = new Map<string, Record<string, unknown>>();
  for (const [k, v] of Object.entries(raw)) {
    const value = v === "" || v === undefined ? null : v;
    const f = FIELD_BY_KEY.get(k)!;
    const bucket = bySection.get(f.sectionId) ?? {};
    bucket[k] = f.type === "number" && typeof value === "string" ? Number(value.replace(",", ".")) : value;
    bySection.set(f.sectionId, bucket);
  }
  const out: Record<string, FieldValue> = {};
  for (const [sectionId, data] of bySection) {
    const parsed = sectionSchema(SECTION_BY_ID.get(sectionId)!).parse(data);
    for (const [k, v] of Object.entries(parsed)) if (!isEmpty(v)) out[k] = v!;
  }
  return out;
}

export async function createReception(
  db: Db,
  actor: Actor,
  input: ReceptionInput,
  client: Client,
  now: Date = new Date(),
): Promise<{ id: string; code: string; discarded: string[] }> {
  const data = receptionInput.parse(input);
  if (data.birthDate > arDate(now)) throw new ClinicalRuleError("La fecha de nacimiento no puede ser futura");
  const parsed = parseReceptionValues(data.values);
  // Cero datos huérfanos: lo que quedó en una rama cerrada (p. ej. adrenalina sin reanimación) no se guarda.
  const { values, discarded } = pruneClosedBranches(parsed);
  const levelId = data.destination === ADMITTING_DESTINATION ? (data.levelId ?? null) : null;

  return db.$transaction(async (tx) => {
    if (levelId) {
      const level = await tx.sector.findFirst({ where: { id: levelId, active: true } });
      if (!level) throw new ClinicalRuleError("Nivel de cuidados inexistente o inactivo");
    }
    const code = await nextReceptionCode(tx, Number(data.birthDate.slice(0, 4)));
    const row = await tx.reception.create({
      data: {
        code,
        birthDate: new Date(`${data.birthDate}T00:00:00Z`),
        birthTime: data.birthTime ?? null,
        data: values,
        destination: data.destination,
        levelId,
        receivedBy: data.receivedBy ?? null,
        source: data.source,
        createdById: actor.userId,
      },
    });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "reception.create",
      entity: "reception",
      entityId: code,
      ip: client.ip,
      diff: {
        destination: data.destination,
        levelId,
        source: data.source,
        fields: Object.keys(values).length,
        discarded: discarded.map((d) => ({ key: d.key, value: d.value })),
      },
    });
    return { id: row.id, code, discarded: discarded.map((d) => d.label) };
  });
}

// ---------------------------------------------------------------------------------------------
// «Internar»: crea la internación con lo ya cargado (maqueta admitFromReception). Origen intramuros,
// desde sala de partos; esos dos quedan editables. Lo tomado de la recepción queda leído en la ficha.

export async function admitFromReception(
  db: Db,
  actor: Actor,
  receptionId: string,
  client: Client,
  now: Date = new Date(),
): Promise<{ id: string; code: string; receptionCode: string }> {
  return db.$transaction(async (tx) => {
    const rec = await tx.reception.findUnique({ where: { id: receptionId } });
    if (!rec) throw new ClinicalRuleError("Recepción inexistente");
    if (rec.admissionId) throw new ClinicalRuleError(`La recepción ${rec.code} ya está internada`);
    if (rec.destination !== ADMITTING_DESTINATION)
      throw new ClinicalRuleError("Solo se interna una recepción con destino Neonatología");

    const recValues = rec.data as Record<string, FieldValue>;
    const birthDate = isoDate(rec.birthDate)!;
    const taken: Record<string, FieldValue> = { birthDate };
    if (rec.birthTime) taken.birthTime = rec.birthTime;
    for (const k of [...REC_PATIENT_KEYS, ...REC_KEYS]) if (!isEmpty(recValues[k])) taken[k] = recValues[k]!;
    const keys = Object.keys(taken);
    const fromReception: FromReception = { code: rec.code, date: birthDate, keys };

    const created = await insertAdmission(tx, actor, {
      fullName: receptionPatientName(recValues.motherName),
      sectorId: rec.levelId,
      values: { ...taken, admitDate: birthDate, origin: "Intramuros", originSector: "Sala de partos" },
      meta: { fromReception },
      startAt: dateAt(birthDate),
      now,
    });
    // Una sola internación por recepción, aun con dos clics simultáneos.
    const { count } = await tx.reception.updateMany({
      where: { id: rec.id, admissionId: null, version: rec.version },
      data: { admissionId: created.id, version: rec.version + 1 },
    });
    if (!count) throw new ClinicalRuleError(`La recepción ${rec.code} ya está internada`);
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "admission.from_reception",
      entity: "admission",
      entityId: created.code,
      ip: client.ip,
      diff: { reception: rec.code, keys, sectorId: rec.levelId },
    });
    return { ...created, receptionCode: rec.code };
  });
}
