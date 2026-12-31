import { z } from "zod";
import { KAISER_MODELS, type KaiserVersion } from "@/reference-data/kaiser";
import { writeAudit } from "@/server/audit/audit";
import type { Client } from "@/server/auth/service";
import type { BedPeriod } from "@/clinical-engine/indicators";
import type { Actor } from "@/server/clinical/census";
import { arDate, isoDate } from "@/server/clinical/record";
import type { Db } from "@/server/db/client";

// Configuración del servicio (maqueta viewConfiguracion): datos institucionales, Kaiser, sectores,
// financiadores y plantillas de indicaciones. La autorización (manageConfig) la hace quien llama.

/** Camas operativas: las del principio y cada cambio con su fecha, en orden (docs/17 PED-66). */
export async function bedPeriods(db: Db, base: number): Promise<BedPeriod[]> {
  const rows = await db.bedPeriod.findMany({ orderBy: { startsOn: "asc" } });
  return [{ from: null, beds: base }, ...rows.map((r) => ({ from: isoDate(r.startsOn), beds: r.beds }))];
}

/** Configuración del servicio. `serviceBeds` son las camas vigentes: las del último cambio. */
export async function getSettings(db: Db) {
  const s = await db.institutionSettings.findUniqueOrThrow({ where: { id: 1 } });
  const beds = await bedPeriods(db, s.serviceBeds);
  return {
    ...s,
    serviceBeds: beds.at(-1)!.beds,
    beds,
    kaiserVersion: (s.kaiserVersion === "2017" ? "2017" : "2024") as KaiserVersion,
  };
}

/** Incidencias que acepta la calculadora oficial para cada versión. */
export function kaiserIncidences(version: KaiserVersion): number[] {
  return Object.keys(KAISER_MODELS[version].intercepts)
    .map(Number)
    .sort((a, b) => a - b);
}

const settingsSchema = z.object({
  name: z.string().trim().min(3, "Nombre de la institución: al menos 3 caracteres").max(160),
  kaiserVersion: z.enum(["2017", "2024"]),
  eosIncidence: z
    .union([z.literal(""), z.coerce.number().positive()])
    .transform((v) => (v === "" ? null : v))
    .nullable(),
});

export async function saveSettings(
  db: Db,
  actor: Actor,
  input: z.input<typeof settingsSchema>,
  client: Client,
) {
  const data = settingsSchema.parse(input);
  if (data.eosIncidence !== null && !kaiserIncidences(data.kaiserVersion).includes(data.eosIncidence))
    throw new z.ZodError([
      {
        code: "custom",
        path: ["eosIncidence"],
        message: "La incidencia tiene que ser una de las que acepta la calculadora oficial",
        input: data.eosIncidence,
      },
    ]);
  await db.$transaction(async (tx) => {
    const before = await tx.institutionSettings.findUniqueOrThrow({ where: { id: 1 } });
    await tx.institutionSettings.update({ where: { id: 1 }, data });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "config.settings_saved",
      entity: "config",
      entityId: "institucion",
      ip: client.ip,
      diff: {
        from: { name: before.name, kaiserVersion: before.kaiserVersion, eosIncidence: before.eosIncidence },
        to: data,
      },
    });
  });
}

const bedsSchema = z.object({
  beds: z
    .string()
    .trim()
    .regex(/^\d+$/, "Camas operativas: escribí un número entero")
    .transform(Number)
    .refine((n) => n <= 80, "Máximo 80 camas"),
  from: z.iso.date("Elegí desde qué fecha rigen"),
});

/**
 * Camas operativas desde una fecha (docs/17 PED-66): la ocupación de cada día usa las de ese día. Cargar
 * dos veces la misma fecha la corrige. 0 = el servicio no tuvo camas habilitadas.
 */
export async function saveServiceBeds(
  db: Db,
  actor: Actor,
  input: z.input<typeof bedsSchema>,
  client: Client,
  now: Date = new Date(),
) {
  const data = bedsSchema.parse(input);
  if (data.from > arDate(now))
    throw new z.ZodError([
      { code: "custom", path: ["from"], message: "La fecha no puede ser futura", input: data.from },
    ]);
  const startsOn = new Date(`${data.from}T00:00:00Z`);
  await db.$transaction(async (tx) => {
    const before = await tx.bedPeriod.findUnique({ where: { startsOn } });
    await tx.bedPeriod.upsert({
      where: { startsOn },
      update: { beds: data.beds },
      create: { startsOn, beds: data.beds },
    });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "config.service_beds_saved",
      entity: "config",
      entityId: "camas",
      ip: client.ip,
      diff: { startsOn: data.from, from: before?.beds ?? null, to: data.beds },
    });
  });
}

/** Quita un cambio de camas cargado por error: desde esa fecha vuelven a regir las anteriores. */
export async function removeBedPeriod(db: Db, actor: Actor, from: string, client: Client) {
  const startsOn = new Date(`${z.iso.date().parse(from)}T00:00:00Z`);
  await db.$transaction(async (tx) => {
    const before = await tx.bedPeriod.findUnique({ where: { startsOn } });
    if (!before) return;
    await tx.bedPeriod.delete({ where: { startsOn } });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "config.service_beds_removed",
      entity: "config",
      entityId: "camas",
      ip: client.ip,
      diff: { startsOn: from, beds: before.beds },
    });
  });
}

const protocolSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (v) => v === "" || /^https?:\/\/\S+$/i.test(v),
    "El enlace al protocolo tiene que empezar con https://",
  )
  .transform((v) => v || null);

/** Enlace al protocolo de categorización por niveles. */
export async function saveLevelProtocol(db: Db, actor: Actor, input: string, client: Client) {
  const levelProtocol = protocolSchema.parse(input);
  await db.$transaction(async (tx) => {
    const before = await tx.institutionSettings.findUniqueOrThrow({ where: { id: 1 } });
    await tx.institutionSettings.update({ where: { id: 1 }, data: { levelProtocol } });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "config.level_protocol_saved",
      entity: "config",
      entityId: "protocolo",
      ip: client.ip,
      diff: { from: before.levelProtocol, to: levelProtocol },
    });
  });
}

export const FINANCIER_KINDS = ["Obra social", "Prepaga"] as const;

/** Reemplaza la lista de financiadores de un tipo (una por línea). Los que salen quedan inactivos. */
export async function saveFinanciers(db: Db, actor: Actor, kind: string, lines: string, client: Client) {
  if (!(FINANCIER_KINDS as readonly string[]).includes(kind))
    throw new Error("Tipo de financiador inexistente");
  const names = [
    ...new Set(
      lines
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean),
    ),
  ].slice(0, 500);
  await db.$transaction(async (tx) => {
    await tx.financier.updateMany({ where: { kind, name: { notIn: names } }, data: { active: false } });
    for (const [i, name] of names.entries())
      await tx.financier.upsert({
        where: { kind_name: { kind, name } },
        update: { active: true, sortOrder: i },
        create: { kind, name, sortOrder: i },
      });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "config.financiers_saved",
      entity: "config",
      entityId: kind,
      ip: client.ip,
      diff: { count: names.length },
    });
  });
}

export async function financiersByKind(db: Db): Promise<Record<string, string[]>> {
  const rows = await db.financier.findMany({
    where: { active: true },
    orderBy: [{ kind: "asc" }, { sortOrder: "asc" }],
  });
  const out: Record<string, string[]> = Object.fromEntries(FINANCIER_KINDS.map((k) => [k, []]));
  for (const r of rows) (out[r.kind] ??= []).push(r.name);
  return out;
}

const templateSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]{3,40}$/)
    .optional(),
  name: z.string().trim().min(3, "Nombre de la plantilla: al menos 3 caracteres").max(120),
  text: z.string().trim().min(1, "La plantilla necesita al menos una indicación").max(5000),
  active: z.boolean(),
});

export async function saveTemplate(
  db: Db,
  actor: Actor,
  input: z.input<typeof templateSchema>,
  client: Client,
) {
  const data = templateSchema.parse(input);
  const id = data.id || `tpl-${Date.now().toString(36)}`;
  await db.$transaction(async (tx) => {
    const before = await tx.indicationTemplate.findUnique({ where: { id } });
    const max = await tx.indicationTemplate.aggregate({ _max: { sortOrder: true } });
    await tx.indicationTemplate.upsert({
      where: { id },
      update: { name: data.name, text: data.text, active: data.active },
      create: {
        id,
        name: data.name,
        text: data.text,
        active: data.active,
        sortOrder: (max._max.sortOrder ?? 0) + 1,
      },
    });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: before ? "config.template_saved" : "config.template_created",
      entity: "config",
      entityId: id,
      ip: client.ip,
      diff: { name: data.name, active: data.active, changedText: before ? before.text !== data.text : true },
    });
  });
  return id;
}

export async function listTemplates(db: Db, onlyActive = false) {
  return db.indicationTemplate.findMany({
    where: onlyActive ? { active: true } : {},
    orderBy: { sortOrder: "asc" },
  });
}
