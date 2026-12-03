import { NO_ISOLATION } from "@/clinical-engine/care-levels";
import { admissionSnapshot, computeDraftDiff, type Snapshot } from "@/clinical-engine/drafts";
import { stayDays } from "@/clinical-engine/hospitalization";
import { stayInput } from "@/clinical-engine/drafts";
import { dayOfLife, isActive } from "@/clinical-engine/unit";
import type { Db } from "@/server/db/client";
import { loadAdmissions } from "./record";

// Encabezado del paciente y estado de los tres pasos (maqueta renderPatientStrip, historySteps).

export async function patientHeader(db: Db, code: string, asOf: string) {
  const [a] = await loadAdmissions(db, { code });
  if (!a) return null;
  const r = a.record;
  const adm = a.raw.documents.find((d) => d.kind === "admission");
  const epi = a.raw.documents.find((d) => d.kind === "epicrisis");
  const admState: [string, string] =
    adm?.status === "validated"
      ? computeDraftDiff((adm.snapshot as Snapshot | null) ?? null, admissionSnapshot(r)).length
        ? ["Firmado, con cambios posteriores", "action"]
        : ["Firmado", "ok"]
      : adm
        ? ["Borrador sin firmar", "action"]
        : ["Sin completar", "action"];
  const stay = stayDays(stayInput(r, asOf));
  const active = isActive(r);
  const epiState: [string, string] =
    epi?.status === "validated"
      ? ["Epicrisis firmada", "ok"]
      : active
        ? ["Al dar el alta", "neutral"]
        : ["Epicrisis sin firmar", "action"];
  return {
    id: a.id,
    code: r.code,
    fullName: r.fullName,
    status: r.status,
    hc: (r.values.hc as string) ?? null,
    gaWeeks: r.values.gaWeeks ?? null,
    gaDays: r.values.gaDays ?? null,
    birthWeight: r.values.birthWeight ?? null,
    dayOfLife: dayOfLife(r, asOf),
    active,
    sectorId: r.sector,
    sectorName: a.raw.sector?.name ?? null,
    steps: [
      { route: "ingreso", title: "Ingreso", state: admState[0], tone: admState[1] },
      {
        route: "internacion",
        title: "Internación",
        state: `${stay} ${stay === 1 ? "día" : "días"}${r.coverage.resp === "completa" ? "" : ", cronología abierta"}`,
        tone: "neutral",
      },
      { route: "egreso", title: "Egreso", state: epiState[0], tone: epiState[1] },
    ],
    levelHistory: r.levelHistory ?? [],
    isolation: r.isolation ?? NO_ISOLATION,
  };
}

export type PatientHeader = NonNullable<Awaited<ReturnType<typeof patientHeader>>>;

/** Niveles de cuidado activos, de mayor a menor complejidad. */
export async function careLevels(db: Db) {
  const rows = await db.sector.findMany({
    where: { active: true },
    orderBy: [{ rank: "asc" }, { sortOrder: "asc" }],
  });
  return rows.map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description,
    rank: s.rank,
    capacity: s.capacity,
  }));
}
