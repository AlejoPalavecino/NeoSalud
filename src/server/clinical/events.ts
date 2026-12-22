import { GROWTH_SERIES, LABS_SERIES, type SeriesData } from "@/clinical-engine/series";
import { z } from "zod";
import { clinicalContext, timelineContext } from "@/clinical-engine/context";
import { pruneClosedBranches, type FieldValue } from "@/clinical-schema";
import {
  pruneRecord,
  recordSchema,
  TIMELINES,
  type TimelineField,
  type TimelineId,
} from "@/clinical-schema/timelines";
import { writeAudit } from "@/server/audit/audit";
import type { Client } from "@/server/auth/service";
import type { Db, Tx } from "@/server/db/client";
import { VersionConflictError, type Actor } from "./census";
import { neuroStudies } from "./record";

// Registros de las cronologías (clinical_events) y tablas seriadas (sección «_series»).
// Validar → podar campos que dejaron de corresponder → guardar con versión → auditar.

export class EventRuleError extends Error {}

const DATE_FIELD: Record<TimelineId, string> = {
  resp: "date",
  nutr: "date",
  iaas: "date",
  cath: "insertDate",
  tx: "date",
  rop: "date",
  surg: "date",
  dxResp: "date",
  dxCardio: "date",
  dxInfec: "date",
  dxNeuro: "date",
  cardio: "date",
  neuroimg: "date",
  metab: "date",
  dxMetab: "date",
};

/** Limpia el formulario: vacíos a ausentes, números como número. */
function clean(id: TimelineId, input: Record<string, unknown>) {
  const out: Record<string, string | number> = {};
  for (const f of TIMELINES[id].fields) {
    const v = input[f.key];
    if (v === "" || v === null || v === undefined) continue;
    if (f.type === "number") {
      const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
      out[f.key] = Number.isFinite(n) ? n : (v as never);
    } else out[f.key] = String(v).trim();
  }
  return out;
}

/** Obligatorio para este registro: un evento migrado sin fecha no obliga a inventarla (D15). */
const requiredFor = (f: TimelineField, migrated: boolean) => !!f.required && !(f.legacyOptional && migrated);

function missingRequired(id: TimelineId, data: Record<string, unknown>, migrated: boolean) {
  return TIMELINES[id].fields
    .filter((f) => requiredFor(f, migrated) && (data[f.key] === undefined || data[f.key] === ""))
    .map((f) => f.label);
}

/** Marca de procedencia de un evento convertido desde una pregunta vieja (MEC-B, docs/12 D22). */
export const MIGRATED_KEY = "migrated";
const isMigrated = (data: unknown) =>
  !!data && typeof data === "object" && (data as Record<string, unknown>)[MIGRATED_KEY] === "Sí";

/**
 * Preguntas que dependen de una cronología (la dilatación ventricular, con al menos una ecografía, RMN o TAC):
 * si la cronología cambió y la rama se cerró, se descartan y se auditan (docs/12 D20).
 */
async function pruneAfterTimelineChange(
  tx: Tx,
  actor: Actor,
  admissionId: string,
  code: string,
  client: Client,
) {
  const studies = await neuroStudies(tx, admissionId);
  const rows = await tx.recordSection.findMany({ where: { admissionId } });
  const values: Record<string, FieldValue> = {};
  for (const r of rows)
    if (!r.section.startsWith("_")) Object.assign(values, r.data as Record<string, FieldValue>);
  const { values: kept, discarded } = pruneClosedBranches(values, {
    ...clinicalContext(values),
    ...timelineContext({ neuroimg: studies }),
  });
  if (!discarded.length) return;
  const gone = new Set(discarded.map((d) => d.key));
  for (const r of rows) {
    if (r.section.startsWith("_")) continue;
    const data = r.data as Record<string, FieldValue>;
    if (!Object.keys(data).some((k) => gone.has(k))) continue;
    const next = Object.fromEntries(Object.entries(data).filter(([k]) => k in kept));
    const { count } = await tx.recordSection.updateMany({
      where: { admissionId, section: r.section, version: r.version },
      data: { data: next, version: r.version + 1, updatedById: actor.userId },
    });
    if (!count) throw new VersionConflictError(r.section, r.version + 1);
  }
  await writeAudit(tx, {
    userId: actor.userId,
    role: actor.role,
    action: "record.branch_discarded",
    entity: "admission",
    entityId: code,
    ip: client.ip,
    diff: {
      reason: "Descarte de rama por cambio de cronología",
      discarded: discarded.map((d) => ({ key: d.key, value: d.value })),
    },
  });
}

export async function saveEvent(
  db: Db,
  actor: Actor,
  admissionId: string,
  kind: TimelineId,
  input: Record<string, unknown>,
  target: { id: string; version: number } | null,
  client: Client,
) {
  if (!(kind in TIMELINES)) throw new EventRuleError("Cronología inexistente");
  // La procedencia sale del registro guardado, nunca del formulario: editar no la borra.
  const stored = target
    ? await db.clinicalEvent.findFirst({ where: { id: target.id, admissionId, kind } })
    : null;
  const migrated = isMigrated(stored?.data);
  const { record, discarded } = pruneRecord(TIMELINES[kind], clean(kind, input));
  const missing = missingRequired(kind, record, migrated);
  if (missing.length) throw new EventRuleError(`Falta completar: ${missing.join(", ")}.`);
  const parsed = recordSchema(TIMELINES[kind], { migrated }).parse(record) as Record<string, string | number>;
  const data: Record<string, string | number> = migrated ? { ...parsed, [MIGRATED_KEY]: "Sí" } : parsed;
  const dateKey = DATE_FIELD[kind];
  const occurredOn = typeof data[dateKey] === "string" ? new Date(`${data[dateKey]}T00:00:00Z`) : null;
  if (
    kind === "cath" &&
    typeof data.removeDate === "string" &&
    typeof data.insertDate === "string" &&
    data.removeDate < data.insertDate
  )
    throw new EventRuleError("La fecha de retiro es anterior a la de instalación.");

  return db.$transaction(async (tx) => {
    const a = await tx.admission.findUniqueOrThrow({ where: { id: admissionId } });
    let saved;
    if (target) {
      const { count } = await tx.clinicalEvent.updateMany({
        where: { id: target.id, admissionId, kind, version: target.version },
        data: { data, occurredOn, version: target.version + 1 },
      });
      if (!count) throw new VersionConflictError(TIMELINES[kind].title, target.version + 1);
      saved = await tx.clinicalEvent.findUniqueOrThrow({ where: { id: target.id } });
    } else {
      saved = await tx.clinicalEvent.create({
        data: { admissionId, kind, data, occurredOn, createdById: actor.userId },
      });
    }
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: target ? "event.updated" : "event.created",
      entity: "admission",
      entityId: a.code,
      ip: client.ip,
      diff: {
        kind,
        event: saved.id,
        data,
        discarded: discarded.map((d) => ({ key: d.key, value: d.value })),
      },
    });
    if (kind === "neuroimg") await pruneAfterTimelineChange(tx, actor, admissionId, a.code, client);
    return saved;
  });
}

export async function deleteEvent(
  db: Db,
  actor: Actor,
  admissionId: string,
  eventId: string,
  client: Client,
) {
  return db.$transaction(async (tx) => {
    const e = await tx.clinicalEvent.findFirst({ where: { id: eventId, admissionId } });
    if (!e) throw new EventRuleError("El registro ya no existe.");
    await tx.clinicalEvent.delete({ where: { id: eventId } });
    const a = await tx.admission.findUniqueOrThrow({ where: { id: admissionId } });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "event.deleted",
      entity: "admission",
      entityId: a.code,
      ip: client.ip,
      // Se guarda el contenido borrado: la auditoría permite reconstruirlo.
      diff: { kind: e.kind, event: e.id, data: e.data as object },
    });
    if (e.kind === "neuroimg") await pruneAfterTimelineChange(tx, actor, admissionId, a.code, client);
  });
}

// ---------------------------------------------------------------------------------------------
// Tablas seriadas (maqueta timelines.js GROWTH y LABS).

export const SERIES_SECTION = "_series";

export const GROWTH_ROWS = GROWTH_SERIES.rows.map((r) => r.id);
export const GROWTH_INPUTS = GROWTH_SERIES.inputs.map(([k]) => k);
export const LABS_ROWS = LABS_SERIES.rows.map((r) => r.id);
export const LABS_INPUTS = LABS_SERIES.inputs.map(([k]) => k);

const cell = z
  .union([z.number(), z.string()])
  .transform((v) => (v === "" ? null : typeof v === "number" ? v : Number(String(v).replace(",", "."))))
  .refine((v) => v === null || Number.isFinite(v), "Valor numérico inválido")
  .nullable()
  .optional();
const rowSchema = (inputs: readonly string[]) =>
  z
    .object({
      date: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .or(z.literal(""))
        .nullable()
        .optional(),
      ...Object.fromEntries(inputs.map((k) => [k, cell])),
    })
    .strict();

/** Guarda un control (una fila) de una tabla seriada. Vacíos quedan sin dato. */
export async function saveSeriesRow(
  db: Db,
  actor: Actor,
  admissionId: string,
  which: "growth" | "labs",
  rowId: string,
  input: Record<string, unknown>,
  expectedVersion: number,
  client: Client,
) {
  const rows: readonly string[] = which === "growth" ? GROWTH_ROWS : LABS_ROWS;
  if (!rows.includes(rowId)) throw new EventRuleError("Control inexistente");
  const parsed = rowSchema(which === "growth" ? GROWTH_INPUTS : LABS_INPUTS).parse(input);
  const row = Object.fromEntries(
    Object.entries(parsed).filter(([, v]) => v !== null && v !== "" && v !== undefined),
  );
  return db.$transaction(async (tx) => {
    const sec = await tx.recordSection.findUnique({
      where: { admissionId_section: { admissionId, section: SERIES_SECTION } },
    });
    const current = sec?.version ?? 0;
    if (current !== expectedVersion) throw new VersionConflictError("Tablas seriadas", current);
    const data = (sec?.data ?? {}) as SeriesData;
    const table = { ...(data[which] ?? {}) };
    if (Object.keys(row).length) table[rowId] = row as Record<string, string | number | null>;
    else delete table[rowId];
    const next = { ...data, [which]: table } as SeriesData & Record<string, object>;
    if (sec)
      await tx.recordSection.update({
        where: { admissionId_section: { admissionId, section: SERIES_SECTION } },
        data: { data: next, version: current + 1, updatedById: actor.userId },
      });
    else
      await tx.recordSection.create({
        data: { admissionId, section: SERIES_SECTION, data: next, updatedById: actor.userId },
      });
    const a = await tx.admission.findUniqueOrThrow({ where: { id: admissionId } });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "series.saved",
      entity: "admission",
      entityId: a.code,
      ip: client.ip,
      diff: { which, row: rowId, values: row },
    });
    return { version: current + 1, data: next };
  });
}
