import { timelineIssues } from "@/clinical-engine/timelines";
import {
  admissionMissingCore,
  dayOfLife,
  defaultStep,
  hasHospitalizationPending,
  isActive,
  patientIssues,
  type DocState,
} from "@/clinical-engine/unit";
import { num } from "@/clinical-engine/format";
import type { Snapshot } from "@/clinical-engine/drafts";
import { TIMELINE_IDS } from "@/clinical-schema/timelines";
import type { Db } from "@/server/db/client";
import { NO_ISOLATION, type Isolation } from "@/clinical-engine/care-levels";
import { careLevels } from "./levels";
import { loadAdmissions, type LoadedAdmission } from "./record";

// Resumen de la unidad para Inicio e Ingreso (maqueta viewInicio, viewIngresos).

function docState(a: LoadedAdmission, kind: "admission" | "epicrisis"): DocState {
  const d = a.raw.documents.find((x) => x.kind === kind);
  return d ? { status: d.status, snapshot: (d.snapshot as Snapshot | null) ?? null } : null;
}

export type UnitPatient = {
  id: string;
  code: string;
  fullName: string;
  hc: string | null;
  motherName: string | null;
  motherDni: string | null;
  status: string;
  sectorId: string | null;
  isolation: Isolation;
  gaWeeks: unknown;
  gaDays: unknown;
  birthWeight: unknown;
  admitDate: string | null;
  dischargeDate: string | null;
  dayOfLife: number | null;
  active: boolean;
  admissionSigned: boolean;
  epicrisisSigned: boolean;
  hasAdmissionDraft: boolean;
  missingAdmission: number;
  issues: ReturnType<typeof patientIssues>;
  step: "ingreso" | "hosp" | "egreso";
};

export function summarize(a: LoadedAdmission, asOf: string): UnitPatient {
  const r = a.record;
  const adm = docState(a, "admission");
  const epi = docState(a, "epicrisis");
  return {
    id: a.id,
    code: r.code,
    fullName: r.fullName,
    hc: (r.values.hc as string) ?? null,
    motherName: (r.values.motherName as string) ?? null,
    motherDni: (r.values.motherDni as string) ?? null,
    status: r.status,
    sectorId: r.sector,
    isolation: r.isolation ?? NO_ISOLATION,
    gaWeeks: r.values.gaWeeks ?? null,
    gaDays: r.values.gaDays ?? null,
    birthWeight: r.values.birthWeight ?? null,
    admitDate: (r.values.admitDate as string) ?? null,
    dischargeDate: r.dischargeDate,
    dayOfLife: dayOfLife(r, asOf),
    active: isActive(r),
    admissionSigned: adm?.status === "validated",
    epicrisisSigned: epi?.status === "validated",
    hasAdmissionDraft: Boolean(adm),
    missingAdmission: admissionMissingCore(r).length,
    issues: patientIssues(r, adm),
    step: defaultStep(r, adm),
  };
}

export type GuardItem = {
  key: string;
  kind: "adm" | "epi" | "fill" | "tl" | "resp";
  group: "firmar" | "completar" | "revisar";
  patient: UnitPatient;
  verb: string;
  tone: "action" | "danger" | "missing";
  text: string;
  href: string;
};

const TIMELINE_TAB: Record<string, string> = {
  resp: "respiratorio",
  nutr: "nutricion",
  iaas: "infeccioso",
  cath: "accesos",
  tx: "hemato",
  rop: "prematurez",
  surg: "procedimientos",
  dxResp: "respiratorio",
  dxCardio: "cardio",
  dxInfec: "infeccioso",
  dxNeuro: "neuro",
};

export async function unitOverview(db: Db, asOf: string) {
  // Por código, como la maqueta (state.patients): la bandeja y el mapa salen siempre en el mismo orden.
  const all = await loadAdmissions(db);
  const patients = all.map((a) => summarize(a, asOf)).sort((a, b) => a.code.localeCompare(b.code));
  const byId = new Map(all.map((a) => [a.id, a]));
  const active = patients.filter((p) => p.active);
  const sectors = await careLevels(db);
  const settings = await db.institutionSettings.findUnique({
    where: { id: 1 },
    select: { serviceBeds: true, levelProtocol: true },
  });

  const unsignedAdm = patients.filter(
    (p) => p.status === "ingreso_incompleto" || (p.active && !p.admissionSigned),
  );
  const pendingEpi = patients.filter((p) => !p.active && !p.epicrisisSigned);
  const pendingData = active.filter((p) => hasHospitalizationPending(byId.get(p.id)!.record, asOf));
  const openResp = active.filter((p) => {
    const ga = num(p.gaWeeks);
    return ga !== null && ga < 32 && byId.get(p.id)!.record.coverage.resp !== "completa";
  });
  const tlIssues = active.flatMap((p) => {
    const rec = byId.get(p.id)!.record;
    return TIMELINE_IDS.flatMap((kind) =>
      timelineIssues(kind, rec.timelines[kind], { dischargeDate: rec.dischargeDate }).map((i) => ({
        patient: p,
        text: i.message,
        tab: TIMELINE_TAB[kind]!,
      })),
    );
  });

  type Todo = { patient: UnitPatient; text: string; tone: "action" | "danger" | "missing"; href: string };
  const base = (p: UnitPatient) => `/pacientes/${p.code}`;
  const todo: Todo[] = [
    ...unsignedAdm.map((p) => ({
      patient: p,
      text: p.status === "ingreso_incompleto" ? "Ingreso incompleto" : "Ingreso sin firmar",
      tone: "action" as const,
      href: `${base(p)}/ingreso`,
    })),
    ...pendingEpi.map((p) => ({
      patient: p,
      text: "Epicrisis sin firmar",
      tone: "action" as const,
      href: `${base(p)}/egreso`,
    })),
    ...tlIssues.map((i) => ({
      patient: i.patient,
      text: i.text,
      tone: "danger" as const,
      href: `${base(i.patient)}/internacion?tab=${i.tab}`,
    })),
    ...openResp.map((p) => ({
      patient: p,
      text: "Cronología respiratoria abierta",
      tone: "missing" as const,
      href: `${base(p)}/internacion?tab=respiratorio`,
    })),
  ];

  // Mi guardia (maqueta guardItems): cada pendiente es una tarea concreta, agrupada en Firmar, Completar
  // y Revisar, en el orden en que conviene resolverla. Un bebé puede tener más de una.
  const guard: GuardItem[] = [
    ...unsignedAdm.map((p) => ({
      key: `adm:${p.code}`,
      kind: "adm" as const,
      group: "firmar" as const,
      patient: p,
      verb: "Firmar",
      tone: "action" as const,
      text: p.status === "ingreso_incompleto" ? "Ingreso incompleto, sin firmar" : "Ingreso sin firmar",
      href: `${base(p)}/ingreso`,
    })),
    ...pendingEpi.map((p) => ({
      key: `epi:${p.code}`,
      kind: "epi" as const,
      group: "firmar" as const,
      patient: p,
      verb: "Firmar",
      tone: "action" as const,
      text: "Epicrisis sin firmar",
      href: `${base(p)}/egreso`,
    })),
    ...active
      .filter((p) => p.missingAdmission)
      .map((p) => ({
        key: `fill:${p.code}`,
        kind: "fill" as const,
        group: "completar" as const,
        patient: p,
        verb: "Completar",
        tone: "missing" as const,
        text:
          p.missingAdmission === 1
            ? "Falta 1 dato del ingreso"
            : `Faltan ${p.missingAdmission} datos del ingreso`,
        href: `${base(p)}/ingreso`,
      })),
    ...tlIssues.map((i, k) => ({
      key: `tl:${i.patient.code}:${k}`,
      kind: "tl" as const,
      group: "revisar" as const,
      patient: i.patient,
      verb: "Revisar",
      tone: "danger" as const,
      text: i.text,
      href: `${base(i.patient)}/internacion?tab=${i.tab}`,
    })),
    ...openResp.map((p) => ({
      key: `resp:${p.code}`,
      kind: "resp" as const,
      group: "revisar" as const,
      patient: p,
      verb: "Revisar",
      tone: "missing" as const,
      text: "Cronología respiratoria abierta",
      href: `${base(p)}/internacion?tab=respiratorio`,
    })),
  ];

  // Soporte respiratorio actual: la modalidad del último cambio registrado (aire ambiente no cuenta).
  const lastResp = (p: UnitPatient) => {
    const list = [...byId.get(p.id)!.record.timelines.resp]
      .filter((r) => r.modality)
      .sort(
        (a, b) =>
          String(a.date ?? "").localeCompare(String(b.date ?? "")) ||
          String(a.time ?? "").localeCompare(String(b.time ?? "")),
      );
    return list.length ? String(list[list.length - 1]!.modality) : null;
  };
  const onSupport = active.map(lastResp).filter((m): m is string => Boolean(m) && m !== "AA");

  const recent = await db.auditLog.findMany({
    where: { entity: "admission" },
    orderBy: { id: "desc" },
    take: 8,
    select: { id: true, at: true, action: true, entityId: true, userId: true },
  });
  const users = await db.user.findMany({ select: { id: true, fullName: true } });
  const nameOf = (id: string | null) => users.find((u) => u.id === id)?.fullName ?? "Sistema";

  return {
    patients,
    active,
    sectors,
    /** Cunas del servicio, intercambiables entre niveles (no hay cunas por nivel). */
    totalBeds: settings?.serviceBeds ?? 12,
    levelProtocol: settings?.levelProtocol ?? null,
    admittedToday: patients.filter((p) => p.admitDate === asOf),
    dischargedToday: patients.filter((p) => p.dischargeDate === asOf),
    unsignedAdm,
    pendingEpi,
    pendingData,
    todo,
    guard,
    onSupport,
    missingAdmissionTotal: active.reduce((n, p) => n + p.missingAdmission, 0),
    recent: recent.map((r) => ({
      id: r.id.toString(),
      at: r.at,
      action: r.action,
      code: r.entityId,
      user: nameOf(r.userId),
    })),
  };
}
