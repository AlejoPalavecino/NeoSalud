import {
  ADMISSION_SECTIONS,
  conditionMet,
  DISCHARGE_SECTIONS,
  HOSPITALIZATION_SECTIONS,
  isEmpty,
  type ContextFlag,
  type Section,
} from "@/clinical-schema";
import { num } from "./format";
import { admissionSnapshot, computeDraftDiff, type Snapshot } from "./drafts";
import { diffDays, stayDays } from "./hospitalization";
import type { ClinicalRecord } from "./record";
import { stayInput } from "./drafts";

// Estado de cada internación para Inicio, Ingreso y el encabezado del paciente
// (portado de maqueta/app.js: isActive, appliesTo, coreMissingFields, tabProgress, patientIssues,
// defaultStepFor, dayOfLife).

export function isActive(rec: Pick<ClinicalRecord, "status">): boolean {
  return rec.status === "hospitalizado" || rec.status === "ingreso_incompleto";
}

/** Día de vida hoy (internados) o al egreso. */
export function dayOfLife(rec: ClinicalRecord, asOf: string): number | null {
  const birth = rec.values.birthDate;
  if (typeof birth !== "string" || !birth) return null;
  const end = isActive(rec) ? asOf : rec.dischargeDate || asOf;
  return diffDays(birth, end);
}

/** Contexto en que una sección existe, como lo muestra la maqueta. */
export function appliesTo(rec: ClinicalRecord, ctx: ContextFlag | undefined, asOf: string): boolean {
  if (!ctx) return true;
  const ga = num(rec.values.gaWeeks);
  const bw = num(rec.values.birthWeight);
  // DBP: nació antes de las 36 semanas y ya llegó (o egresó) a esa edad corregida.
  if (ctx === "lt36")
    return ga !== null && ga < 36 && (!isActive(rec) || ga + stayDays(stayInput(rec, asOf)) / 7 >= 36);
  if (ctx === "preterm") return (ga !== null && ga < 32) || (bw !== null && bw < 1500);
  return true;
}

/** Variables núcleo del ingreso visibles y sin responder (sin las de calculadoras). */
export function admissionMissingCore(rec: ClinicalRecord) {
  return ADMISSION_SECTIONS.flatMap((s) => s.fields).filter(
    (f) => f.core && !f.onlyWhen && conditionMet(rec.values, f.showIf) && isEmpty(rec.values[f.key]),
  );
}

export const HOSPITALIZATION_TABS = [
  { id: "respiratorio", label: "Respiratorio" },
  { id: "cardio", label: "Cardiovascular" },
  { id: "infeccioso", label: "Infeccioso" },
  { id: "nutricion", label: "Nutrición y crecimiento" },
  { id: "prematurez", label: "Prematurez", applies: "preterm" as const },
  { id: "neuro", label: "Neurológico" },
  { id: "hemato", label: "Hematología" },
  { id: "accesos", label: "Accesos vasculares" },
  { id: "procedimientos", label: "Procedimientos" },
  { id: "epicrisis", label: "Epicrisis y egreso" },
] as const;

function tabSections(rec: ClinicalRecord, tabId: string, asOf: string): readonly Section[] {
  if (tabId === "epicrisis") return DISCHARGE_SECTIONS;
  return HOSPITALIZATION_SECTIONS.filter((s) => s.tab === tabId && appliesTo(rec, s.applies, asOf));
}

/** Preguntas núcleo visibles sin responder en una pestaña. El egreso de un internado no está pendiente. */
export function tabProgress(rec: ClinicalRecord, tabId: string, asOf: string) {
  if (tabId === "epicrisis" && isActive(rec)) return { total: 0, missing: 0, later: true };
  const fields = tabSections(rec, tabId, asOf)
    .flatMap((s) => s.fields)
    .filter((f) => f.core && conditionMet(rec.values, f.showIf));
  const filled = fields.filter((f) => !isEmpty(rec.values[f.key])).length;
  return { total: fields.length, missing: fields.length - filled, later: false };
}

export function hasHospitalizationPending(rec: ClinicalRecord, asOf: string): boolean {
  return HOSPITALIZATION_TABS.some(
    (t) =>
      t.id !== "epicrisis" &&
      appliesTo(rec, "applies" in t ? t.applies : undefined, asOf) &&
      tabProgress(rec, t.id, asOf).missing > 0,
  );
}

export type DocState = { status: "draft" | "validated" | "amended"; snapshot: Snapshot | null } | null;

export type Issue = {
  tone: "action" | "missing" | "danger";
  text: string;
  step: "ingreso" | "hosp" | "egreso";
};

/** Lo que hay que resolver en un paciente, de más a menos urgente (cuna del mapa). */
export function patientIssues(rec: ClinicalRecord, admissionDoc: DocState): Issue[] {
  const issues: Issue[] = [];
  if (rec.status === "ingreso_incompleto")
    issues.push({ tone: "action", text: "Ingreso sin firmar", step: "ingreso" });
  else if (
    admissionDoc?.status === "validated" &&
    computeDraftDiff(admissionDoc.snapshot, admissionSnapshot(rec)).length
  )
    issues.push({ tone: "action", text: "Ingreso firmado con cambios posteriores", step: "ingreso" });
  if (isActive(rec)) {
    const missing = admissionMissingCore(rec).length;
    if (missing)
      issues.push({
        tone: "missing",
        text: missing === 1 ? "Falta 1 dato del ingreso" : `Faltan ${missing} datos del ingreso`,
        step: "ingreso",
      });
    const ga = num(rec.values.gaWeeks);
    if (ga !== null && ga < 32 && rec.coverage.resp !== "completa")
      issues.push({ tone: "missing", text: "Cronología respiratoria abierta", step: "hosp" });
  }
  return issues;
}

/** Paso que se abre al tocar una cuna: el que necesita atención. */
export function defaultStep(rec: ClinicalRecord, admissionDoc: DocState): "ingreso" | "hosp" | "egreso" {
  if (rec.status === "ingreso_incompleto" || admissionDoc?.status !== "validated") return "ingreso";
  return isActive(rec) ? "hosp" : "egreso";
}
