import { z } from "zod";
import { pruneRecord, recordSchema, TIMELINES, type TimelineId } from "@/clinical-schema/timelines";
import { writeAudit } from "@/server/audit/audit";
import type { Client } from "@/server/auth/service";
import type { Db } from "@/server/db/client";
import { VersionConflictError, type Actor } from "./census";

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

function missingRequired(id: TimelineId, data: Record<string, unknown>) {
  return TIMELINES[id].fields
    .filter((f) => f.required && (data[f.key] === undefined || data[f.key] === ""))
    .map((f) => f.label);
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
  const { record, discarded } = pruneRecord(TIMELINES[kind], clean(kind, input));
  const missing = missingRequired(kind, record);
  if (missing.length) throw new EventRuleError(`Falta completar: ${missing.join(", ")}.`);
  const data = recordSchema(TIMELINES[kind]).parse(record) as Record<string, string | number>;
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
      diff: { kind, event: saved.id, data, discarded: discarded.map((d) => d.key) },
    });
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
  });
}

// ---------------------------------------------------------------------------------------------
// Tablas seriadas (maqueta timelines.js GROWTH y LABS).

export const SERIES_SECTION = "_series";

export const GROWTH_ROWS = ["d7", "d14", "d28", "w36", "alta"] as const;
export const GROWTH_INPUTS = [
  "weight",
  "length",
  "hc",
  "zWeight",
  "zLength",
  "zHc",
  "milk",
  "formula",
] as const;
export const LABS_ROWS = [15, 30, 45, 60, 75, 90, 105, 120].map((d) => `d${d}`);
export const LABS_INPUTS = [
  "hto",
  "hb",
  "retic",
  "ca",
  "p",
  "fal",
  "ggt",
  "rtp",
  "vitd",
  "pth",
  "ferritin",
  "na",
  "k",
  "cl",
  "bun",
  "creat",
  "alb",
  "bt",
  "bd",
] as const;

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

export type SeriesData = {
  growth?: Record<string, Record<string, string | number | null>>;
  labs?: Record<string, Record<string, string | number | null>>;
};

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
