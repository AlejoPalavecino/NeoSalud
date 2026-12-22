import { z } from "zod";
import { YESNO_OTHER } from "./options";
import { ADMISSION_SECTIONS } from "./sections/admission";
import { DISCHARGE_SECTIONS } from "./sections/discharge";
import { HOSPITALIZATION_SECTIONS } from "./sections/hospitalization";
import type { Condition, Context, Field, FieldValue, Option, Section, Values } from "./types";

// Lógica del esquema declarativo (portada de maqueta/schema.js: conditionMet, discardClosedBranches).
// De una sola definición salen: visibilidad, poda de ramas, validación Zod y diccionario (ADR-004).

export const ALL_SECTIONS: readonly Section[] = [
  ...ADMISSION_SECTIONS,
  ...HOSPITALIZATION_SECTIONS,
  ...DISCHARGE_SECTIONS,
];

export type FieldRef = Field & { sectionId: string };

export const ALL_FIELDS: readonly FieldRef[] = ALL_SECTIONS.flatMap((s) =>
  s.fields.map((f) => ({ ...f, sectionId: s.id })),
);

export const FIELD_BY_KEY: ReadonlyMap<string, FieldRef> = new Map(ALL_FIELDS.map((f) => [f.key, f]));

export const SECTION_BY_ID: ReadonlyMap<string, Section> = new Map(ALL_SECTIONS.map((s) => [s.id, s]));

export function optionValue(o: Option): string {
  return typeof o === "string" ? o : o[0];
}

export function optionLabel(o: Option): string {
  return typeof o === "string" ? o : o[1];
}

/** Valores aceptados por un campo de opciones (incluye las «otras respuestas» de yesno). */
export function allowedValues(f: Field): readonly string[] | null {
  if (f.type === "yesno") return ["Sí", "No", ...YESNO_OTHER];
  if (f.options) return [...f.options.map(optionValue), ...(f.legacy ?? []).map(([v]) => v)];
  return null;
}

/** ¿Es una opción discontinuada del campo? (docs/13 D24) */
export function isLegacyValue(f: Field, v: FieldValue | undefined): boolean {
  return typeof v === "string" && (f.legacy ?? []).some(([val]) => val === v);
}

export function isEmpty(v: FieldValue | undefined): boolean {
  return v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
}

/** ¿Se cumple la condición? Un campo cuyo padre está oculto también está oculto (ramas anidadas). */
export function conditionMet(values: Values, c: Condition | undefined, ctx: Context = {}): boolean {
  if (!c) return true;
  if ("anyOf" in c) return c.anyOf.some((sub) => conditionMet(values, sub, ctx));
  if ("context" in c) return ctx[c.context] === true;
  const parent = FIELD_BY_KEY.get(c.key);
  if (parent && !fieldVisible(values, parent, ctx)) return false;
  const v = values[c.key];
  if ("has" in c) return Array.isArray(v) && v.includes(c.has);
  if ("notEq" in c) return v !== c.notEq;
  if ("in" in c) return typeof v === "string" && c.in.includes(v);
  return v === c.eq;
}

export function sectionApplies(s: Section, ctx: Context): boolean {
  return !s.applies || ctx[s.applies] === true;
}

/** El campo existe para estos valores y este contexto. */
export function fieldVisible(values: Values, f: Field, ctx: Context = {}): boolean {
  const section = SECTION_BY_ID.get((f as FieldRef).sectionId ?? FIELD_BY_KEY.get(f.key)?.sectionId ?? "");
  if (section && !sectionApplies(section, ctx)) return false;
  if (f.onlyWhen && ctx[f.onlyWhen] !== true) return false;
  return conditionMet(values, f.showIf, ctx);
}

export type Discarded = { key: string; label: string; value: FieldValue };

/**
 * Descarta los valores de campos que quedaron ocultos (rama cerrada, sección o calculadora que dejó
 * de aplicar). Devuelve los valores limpios y lo descartado, para la auditoría. No modifica la entrada.
 *
 * El contexto (kaiser, neocosur, lt36, preterm) lo calcula el motor; si no se pasa o falta una parte,
 * los campos que dependen de lo desconocido NO se descartan (no se sabe si aplican).
 */
export function pruneClosedBranches(
  values: Values,
  ctx?: Context,
): { values: Record<string, FieldValue>; discarded: Discarded[] } {
  const out: Record<string, FieldValue> = {};
  for (const [k, v] of Object.entries(values)) if (v !== undefined) out[k] = v;
  const discarded: Discarded[] = [];
  // Lo que el motor no pudo definir (falta el dato) cuenta como «aplica»: no se descarta nada por eso.
  const pruneCtx: Context = {
    kaiser: ctx?.kaiser ?? true,
    neocosur: ctx?.neocosur ?? true,
    lt36: ctx?.lt36 ?? true,
    preterm: ctx?.preterm ?? true,
    neuroImaging: ctx?.neuroImaging ?? true,
  };
  // Varias pasadas: descartar un padre puede cerrar a sus hijos.
  let changed = true;
  while (changed) {
    changed = false;
    for (const f of ALL_FIELDS) {
      const v = out[f.key];
      if (isEmpty(v)) continue;
      const visible = fieldVisible(out, f, pruneCtx);
      if (!visible) {
        discarded.push({ key: f.key, label: f.label, value: v ?? null });
        delete out[f.key];
        changed = true;
      }
    }
  }
  return { values: out, discarded };
}

/** Variables núcleo visibles sin responder (para «ingreso incompleto» y antes de firmar). */
export function missingCoreFields(
  values: Values,
  sections: readonly Section[],
  ctx: Context = {},
): FieldRef[] {
  return sections
    .filter((s) => sectionApplies(s, ctx))
    .flatMap((s) => s.fields.map((f) => ({ ...f, sectionId: s.id })))
    .filter((f) => f.core && !f.optional && fieldVisible(values, f, ctx) && isEmpty(values[f.key]));
}

// ---------------------------------------------------------------------------------------------
// Validación (Zod). Todos los campos son opcionales al guardar (se puede guardar a medias); lo que
// se valida es que lo cargado tenga el tipo, rango y opción correctos.

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function fieldSchema(f: Field): z.ZodType<FieldValue> {
  const allowed = allowedValues(f);
  switch (f.type) {
    case "number": {
      let n = z.number({ error: `${f.label}: tiene que ser un número` });
      if (f.min !== undefined) n = n.min(f.min, `${f.label}: mínimo ${f.min}`);
      if (f.max !== undefined) n = n.max(f.max, `${f.label}: máximo ${f.max}`);
      return n.nullable();
    }
    case "date":
      return z
        .string()
        .regex(ISO_DATE, `${f.label}: fecha inválida`)
        .refine((d) => !Number.isNaN(Date.parse(d)), `${f.label}: fecha inválida`)
        .nullable();
    case "time":
      return z.string().regex(TIME, `${f.label}: hora inválida`).nullable();
    case "checkgroup": {
      const item = allowed ? z.enum(allowed as [string, ...string[]]) : z.string();
      return z
        .array(item)
        .refine((list) => new Set(list).size === list.length, `${f.label}: opciones repetidas`)
        .refine(
          (list) => !f.exclusive || !list.includes(f.exclusive) || list.length === 1,
          `${f.label}: «${f.exclusive}» no puede ir con otras opciones`,
        )
        .nullable();
    }
    case "select":
    case "yesno":
      if (allowed)
        return z.enum(allowed as [string, ...string[]], { error: `${f.label}: opción inválida` }).nullable();
      return z.string().max(200).nullable(); // catálogo: se valida contra la base en el servidor
    case "combo":
    case "text":
      return z.string().max(500, `${f.label}: demasiado largo`).nullable();
    case "textarea":
      return z.string().max(10_000, `${f.label}: demasiado largo`).nullable();
  }
}

/** Esquema Zod de una sección: solo acepta sus campos (strict). */
export function sectionSchema(section: Section) {
  return z.strictObject(
    Object.fromEntries(section.fields.map((f) => [f.key, fieldSchema(f).optional()])) as Record<
      string,
      z.ZodOptional<z.ZodType<FieldValue>>
    >,
  );
}

// ---------------------------------------------------------------------------------------------
// Diccionario de datos (RF-15): se genera del esquema, nunca se escribe a mano.

export type DictionaryEntry = {
  area: string;
  section: string;
  key: string;
  label: string;
  type: string;
  core: boolean;
  options: string;
  condition: string;
};

function describeCondition(c: Condition | undefined): string {
  if (!c) return "";
  if ("anyOf" in c) return c.anyOf.map(describeCondition).join(" o ");
  if ("context" in c)
    return c.context === "neuroImaging" ? "hay al menos una ecografía, RMN o TAC" : `aplica ${c.context}`;
  const label = FIELD_BY_KEY.get(c.key)?.label ?? c.key;
  if ("has" in c) return `${label} incluye «${c.has}»`;
  if ("notEq" in c) return `${label} distinto de «${c.notEq}»`;
  if ("in" in c) return `${label} ∈ {${c.in.join(", ")}}`;
  return `${label} = «${c.eq}»`;
}

export function dataDictionary(): DictionaryEntry[] {
  return ALL_FIELDS.map((f) => {
    const s = SECTION_BY_ID.get(f.sectionId)!;
    const allowed = allowedValues(f);
    const conds = [
      s.applies ? `sección: aplica ${s.applies}` : "",
      f.onlyWhen ? `si aplica ${f.onlyWhen}` : "",
      describeCondition(f.showIf),
      f.formerLabel ? `antes: «${f.formerLabel}»` : "",
    ].filter(Boolean);
    return {
      area: s.area,
      section: s.title,
      key: f.key,
      label: f.label,
      type: f.type,
      core: f.core,
      options: f.catalog ? `catálogo: ${f.catalog}` : (allowed?.join(" | ") ?? ""),
      condition: conds.join("; "),
    };
  });
}
