import { FIELD_BY_KEY, isEmpty, optionLabel, type FieldValue, type Values } from "@/clinical-schema";
import type { Isolation, LevelStep } from "./care-levels";
import { fmtDate, MISSING, num } from "./format";
import type { TimelineId } from "@/clinical-schema/timelines";
import type { NormalizedRecord } from "./timelines";

// Registro clínico completo de una internación, tal como lo consume el motor (borradores,
// estadísticas). El servidor lo arma desde las tablas; los tests de contraste, desde la maqueta.

export type ClinicalRecord = {
  /** ID visible NEO-AAAA-NNNNNN. */
  code: string;
  fullName: string;
  /** Nivel de cuidados actual (id: UCI, UTI1, UTI2, CE). */
  sector: string | null;
  /** Nombre del nivel actual («UTI 1»), para los textos. */
  sectorName?: string | null;
  /** Recorrido por niveles, en orden. */
  levelHistory?: readonly LevelStep[];
  /** Aislamiento (transversal al nivel). */
  isolation?: Isolation;
  status: "ingreso_incompleto" | "hospitalizado" | "egresado" | "fallecido" | string;
  /** Fecha de egreso efectiva (cierra la internación). */
  dischargeDate: string | null;
  /** Valores de todas las secciones (ingreso, hospitalización, egreso), por clave del esquema. */
  values: Values;
  /** Diagnósticos de ingreso: código CIE-10 del catálogo o «SCT:<código>» (solo SNOMED CT). */
  diagnoses: readonly string[];
  dischargeDiagnoses: readonly string[];
  /** SNOMED CT asignado a mano a diagnósticos sin equivalente 1:1. */
  dxSnomed: Readonly<Record<string, string>>;
  /** Término de los diagnósticos cargados solo con SNOMED CT. */
  dxCustom: Readonly<Record<string, { term?: string }>>;
  /** Modelo base de indicaciones elegido (vacío = el del nivel actual). */
  indicationProfile: string | null;
  /** Complementos de indicaciones elegidos (Respiratorio, Ictericia…). */
  indicationAddons?: readonly string[];
  /** Bloque de «Respiratorio» elegido a mano (docs/13 D25); vacío = el de la modalidad actual. */
  indicationRespBlock?: string | null;
  /** Resultados registrados de los predictores oficiales de Neocosur (0 a 1). */
  neocosurMort: string | null;
  neocosurHic: string | null;
  /** Registros de cada cronología, incluidos los diagnósticos por sistema (dxResp, dxCardio…). */
  timelines: Readonly<Record<TimelineId, readonly NormalizedRecord[]>>;
  coverage: { resp: string | null; nutr: string | null; iaas: string | null };
  /**
   * Respuestas a preguntas que pasaron a cronología (MEC-B) y no se convirtieron en evento: «No»,
   * «Desconocido», «No aplica»… Se conservan tal cual (docs/12 D14). Claves: hypoglycemia,
   * cardio.echo, neuro.usDone, neuro.mriDone.
   */
  prior?: Readonly<Record<string, string>>;
  /**
   * Ingreso firmado vigente (docs/12 PED-17): su texto se copia al punto 3 de la epicrisis. Ausente o
   * sin texto = no hay ingreso firmado y el punto 3 se arma con frases fijas.
   */
  signedAdmission?: { text: string; signedBy?: string | null; signedAt?: string | null };
};

export function val(rec: ClinicalRecord, key: string): FieldValue {
  return rec.values[key] ?? null;
}

/** Valor legible de una variable del esquema; vacío → «Sin responder» (portado de fieldText). */
export function fieldText(rec: ClinicalRecord, key: string, missing: string = MISSING): string {
  const f = FIELD_BY_KEY.get(key);
  const v = rec.values[key];
  if (!f || isEmpty(v)) return missing;
  if (Array.isArray(v)) return v.join(", ");
  if (f.type === "number" && num(v) !== null) return num(v)!.toLocaleString("es-AR");
  const pair = (f.options ?? []).find((o) => (typeof o === "string" ? o : o[0]) === String(v));
  const out = pair ? optionLabel(pair) : String(v);
  return f.type === "date" ? fmtDate(out) : out;
}

export function fieldIs(rec: ClinicalRecord, key: string, value: string): boolean {
  return String(rec.values[key] ?? "") === value;
}

/** «Sin responder» si falta; si no, el valor (números con formato argentino) y la unidad. */
export function valOrMissing(v: unknown, suffix?: string): string {
  if (v === null || v === undefined || v === "") return MISSING;
  const shown = typeof v === "number" ? v.toLocaleString("es-AR") : String(v);
  return suffix ? `${shown} ${suffix}` : shown;
}

export function sexLabel(s: unknown): string {
  return s === "F" ? "Femenino" : s === "M" ? "Masculino" : s === "I" ? "Indeterminado" : MISSING;
}

/** Decimal con coma. */
export const dec = (v: number | string) => String(v).replace(".", ",");
