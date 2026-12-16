import { timelineContext } from "./context";
import type { TimelineId } from "@/clinical-schema/timelines";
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

export type CorrectedGa = { weeks: number; days: number; approx: boolean };

/**
 * EG corregida (docs/13 PED-31): EG al nacer + días de vida a hoy (internados) o al egreso. Sin EG
 * o sin fecha de nacimiento no se calcula. Si la EG no tiene días se cuenta desde +0 y se marca
 * «approx»: puede correrse hasta 6 días y no se muestra como exacta.
 */
export function correctedGa(rec: ClinicalRecord, asOf: string): CorrectedGa | null {
  const w = num(rec.values.gaWeeks);
  const dol = dayOfLife(rec, asOf);
  if (w === null || dol === null) return null;
  const d = num(rec.values.gaDays);
  const total = w * 7 + (d ?? 0) + dol;
  return { weeks: Math.floor(total / 7), days: total % 7, approx: d === null };
}

export function fmtCorrectedGa(c: CorrectedGa): string {
  return `${c.approx ? "≈ " : ""}${c.weeks}+${c.days}`;
}

/** Dato de las cabeceras: solo internados y mientras la EG corregida sea menor de 44 semanas. */
export function correctedGaFact(rec: ClinicalRecord, asOf: string): string | null {
  if (!isActive(rec)) return null;
  const c = correctedGa(rec, asOf);
  if (!c) return "EG corregida sin dato";
  return c.weeks < 44 ? `EG corregida ${fmtCorrectedGa(c)}` : null;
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
    (f) =>
      f.core &&
      !f.onlyWhen &&
      conditionMet(rec.values, f.showIf, timelineContext(rec.timelines)) &&
      isEmpty(rec.values[f.key]),
  );
}

/** Registro de una pestaña: una cronología o una tabla seriada. */
export type TabPanel = {
  id: TimelineId | "growth" | "labs";
  /** Va antes de las preguntas del sistema. */
  before?: boolean;
  /** Pregunta que lo habilita: aparece cuando vale «Sí» (como en la referencia). */
  when?: string;
  /** Va justo después de esta sección (si la pestaña la muestra). */
  after?: string;
};

export type HospitalizationTab = {
  id: string;
  label: string;
  applies?: ContextFlag;
  panels?: readonly TabPanel[];
};

// maqueta/app.js HE_TABS (sin «Resumen», que no tiene preguntas).
export const HOSPITALIZATION_TABS: readonly HospitalizationTab[] = [
  // Diagnósticos por sistema (MEC-A): al final de su pestaña, sin pregunta que los habilite.
  {
    id: "respiratorio",
    label: "Respiratorio",
    panels: [{ id: "resp", before: true }, { id: "dxResp" }],
  },
  { id: "cardio", label: "Cardiovascular", panels: [{ id: "cardio" }, { id: "dxCardio" }] },
  {
    id: "infeccioso",
    label: "Infeccioso",
    panels: [{ id: "iaas", when: "iaas" }, { id: "dxInfec" }],
  },
  {
    id: "nutricion",
    label: "Nutrición y crecimiento",
    panels: [
      { id: "nutr", before: true },
      { id: "growth", when: "growthSeries" },
    ],
  },
  {
    id: "prematurez",
    label: "Prematurez",
    applies: "preterm",
    panels: [
      { id: "labs", when: "biweeklyLabs" },
      { id: "rop", when: "ropScreening" },
    ],
  },
  {
    id: "neuro",
    label: "Neurológico",
    panels: [{ id: "neuroimg", after: "h-neuro" }, { id: "dxNeuro" }],
  },
  {
    id: "hemato",
    label: "Hematología",
    panels: [{ id: "tx", when: "transfusionNeeded", after: "h-transfusion" }],
  },
  // D21: quinto sistema de MEC-A; la hipoglucemia pasó de Hematología a esta cronología (PED-16).
  { id: "metabolico", label: "Metabólico", panels: [{ id: "metab" }, { id: "dxMetab" }] },
  { id: "accesos", label: "Accesos vasculares", panels: [{ id: "cath" }] },
  { id: "procedimientos", label: "Procedimientos", panels: [{ id: "surg", when: "surgeryDuring" }] },
  { id: "epicrisis", label: "Epicrisis y egreso" },
];

/** Registros de la pestaña que corresponde mostrar según las respuestas. */
export function shownPanels(rec: ClinicalRecord, tab: HospitalizationTab): readonly TabPanel[] {
  return (tab.panels ?? []).filter((x) => !x.when || rec.values[x.when] === "Sí");
}

export function tabSections(rec: ClinicalRecord, tabId: string, asOf: string): readonly Section[] {
  if (tabId === "epicrisis") return DISCHARGE_SECTIONS;
  return HOSPITALIZATION_SECTIONS.filter((s) => s.tab === tabId && appliesTo(rec, s.applies, asOf));
}

/** Preguntas núcleo visibles sin responder en una pestaña. El egreso de un internado no está pendiente. */
export function tabProgress(rec: ClinicalRecord, tabId: string, asOf: string) {
  if (tabId === "epicrisis" && isActive(rec)) return { total: 0, missing: 0, later: true };
  const fields = tabSections(rec, tabId, asOf)
    .flatMap((s) => s.fields)
    .filter((f) => f.core && conditionMet(rec.values, f.showIf, timelineContext(rec.timelines)));
  const filled = fields.filter((f) => !isEmpty(rec.values[f.key])).length;
  return { total: fields.length, missing: fields.length - filled, later: false };
}

export function hasHospitalizationPending(rec: ClinicalRecord, asOf: string): boolean {
  return HOSPITALIZATION_TABS.some(
    (t) =>
      t.id !== "epicrisis" && appliesTo(rec, t.applies, asOf) && tabProgress(rec, t.id, asOf).missing > 0,
  );
}

/** Preguntas sin responder en todas las pestañas que aplican (lista de Hospitalización). */
export function hospitalizationPending(rec: ClinicalRecord, asOf: string): number {
  return HOSPITALIZATION_TABS.filter((t) => appliesTo(rec, t.applies, asOf)).reduce(
    (a, t) => a + tabProgress(rec, t.id, asOf).missing,
    0,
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
