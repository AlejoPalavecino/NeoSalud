import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createContext, runInContext } from "node:vm";
import { ALL_FIELDS, SECTION_BY_ID, type FieldValue } from "@/clinical-schema";

// Carga la maqueta (HTML/JS puro) en un contexto aislado de Node para contrastar el producto contra
// ella: «el producto hace lo mismo que la maqueta» se verifica con código, no a ojo.
// La maqueta no se importa desde src/: solo desde estos tests.

const FILES = ["data.js", "cohort.js", "engine.js", "schema.js", "timelines.js"];

/* eslint-disable @typescript-eslint/no-explicit-any */
export type MaquetaPatient = Record<string, any>;

export function loadMaqueta() {
  const window: Record<string, any> = {};
  const ctx = createContext({ window, console, Date, Math, JSON, Intl });
  for (const f of FILES) runInContext(readFileSync(join("maqueta", f), "utf8"), ctx, { filename: f });
  return {
    data: window.NEOSALUD_DATA,
    engine: window.NEOSALUD_ENGINE,
    schema: window.NEOSALUD_SCHEMA,
    timelines: window.NEOSALUD_TIMELINES,
    /** Los 30 pacientes ficticios de la maqueta, recién generados. */
    patients(): MaquetaPatient[] {
      return window.NEOSALUD_DATA.createSeedState().patients;
    },
  };
}

function containerOf(p: MaquetaPatient, key: string): any {
  const f = ALL_FIELDS.find((x) => x.key === key)!;
  if (f.scope === "patient") return p;
  const area = SECTION_BY_ID.get(f.sectionId)!.area;
  if (area === "hospitalization") return (p.hosp ??= {});
  if (area === "discharge") return (p.discharge ??= {});
  return (p.admission ??= {});
}

/** Valores de un paciente de la maqueta en el formato del producto ("" → ausente). */
export function toValues(p: MaquetaPatient): Record<string, FieldValue> {
  const out: Record<string, FieldValue> = {};
  for (const f of ALL_FIELDS) {
    let obj = containerOf(p, f.key);
    for (const k of f.key.split(".")) obj = obj == null ? undefined : obj[k];
    if (obj === undefined || obj === null || obj === "" || (Array.isArray(obj) && obj.length === 0)) continue;
    out[f.key] = obj as FieldValue;
  }
  return out;
}

/** Escribe un valor en el paciente de la maqueta (para perturbarlo). */
export function setMaquetaValue(p: MaquetaPatient, key: string, value: unknown) {
  let obj = containerOf(p, key);
  const parts = key.split(".");
  for (const k of parts.slice(0, -1)) obj = obj[k] ??= {};
  obj[parts.at(-1)!] = value;
}
/* eslint-enable @typescript-eslint/no-explicit-any */
