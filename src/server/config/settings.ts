import { z } from "zod";
import { KAISER_MODELS, type KaiserVersion } from "@/reference-data/kaiser";
import { writeAudit } from "@/server/audit/audit";
import type { Client } from "@/server/auth/service";
import type { Actor } from "@/server/clinical/census";
import type { Db } from "@/server/db/client";

// Configuración del servicio (maqueta viewConfiguracion): datos institucionales, Kaiser, sectores,
// financiadores y plantillas de indicaciones. La autorización (manageConfig) la hace quien llama.

export async function getSettings(db: Db) {
  const s = await db.institutionSettings.findUniqueOrThrow({ where: { id: 1 } });
  return { ...s, kaiserVersion: (s.kaiserVersion === "2017" ? "2017" : "2024") as KaiserVersion };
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

export async function saveSectorCapacity(
  db: Db,
  actor: Actor,
  sectorId: string,
  capacity: number,
  client: Client,
) {
  const n = z.coerce.number().int().min(0, "Mínimo 0").max(60, "Máximo 60").parse(capacity);
  await db.$transaction(async (tx) => {
    const before = await tx.sector.findUniqueOrThrow({ where: { id: sectorId } });
    await tx.sector.update({ where: { id: sectorId }, data: { capacity: n } });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "config.sector_saved",
      entity: "config",
      entityId: sectorId,
      ip: client.ip,
      diff: { capacity: { from: before.capacity, to: n } },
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
