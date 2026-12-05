import type { ClinicalRecord } from "@/clinical-engine/record";
import { normalizeRecord } from "@/clinical-engine/timelines";
import type { TimelineId } from "@/clinical-schema/timelines";
import { loadMaqueta, toValues, type MaquetaPatient } from "./maqueta";

// Pacientes de la maqueta convertidos al registro clínico del producto (para los contrastes).

export const maqueta = loadMaqueta();

/* eslint-disable @typescript-eslint/no-explicit-any */
const LIST: Record<TimelineId, string> = {
  resp: "respEvents",
  nutr: "nutrEvents",
  iaas: "iaasEpisodes",
  cath: "catheters",
  tx: "transfusions",
  rop: "ropExams",
  surg: "surgeries",
};

const clean = (r: Record<string, any>) =>
  Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v === "" || v === undefined ? null : v]));

export function toRecord(p: MaquetaPatient): ClinicalRecord {
  const a = p.admission ?? {};
  const h = p.hosp ?? {};
  const d = p.discharge ?? {};
  const tl = Object.fromEntries(
    (Object.keys(LIST) as TimelineId[]).map((id) => [
      id,
      (h[LIST[id]] ?? []).map((r: any, i: number) =>
        normalizeRecord(id, { ...clean(r), id: r.id ?? `r${i}` }, p.birthDate),
      ),
    ]),
  ) as ClinicalRecord["timelines"];
  return {
    code: p.id,
    fullName: p.fullName,
    sector: p.sector || null,
    sectorName: maqueta.data.SECTORS.find((s: any) => s.id === p.sector)?.name ?? null,
    levelHistory: (p.levelHistory ?? []).map((h: any) => ({
      date: h.date,
      level: h.level,
      from: h.from || null,
      reason: h.reason || null,
    })),
    isolation: p.isolation?.active
      ? {
          active: true,
          types: [...(p.isolation.types ?? [])],
          reason: p.isolation.reason || null,
          since: p.isolation.since || null,
        }
      : { active: false, types: [], reason: null, since: null },
    status: p.status,
    dischargeDate: p.dischargeDate || null,
    values: toValues(p),
    diagnoses: a.diagnoses ?? [],
    dischargeDiagnoses: d.diagnoses ?? [],
    dxSnomed: a.dxSnomed ?? {},
    dxCustom: a.dxCustom ?? {},
    indicationProfile: a.indicationProfile || null,
    indicationAddons: a.indicationAddons ?? [],
    neocosurMort: a.neocosurMort || null,
    neocosurHic: a.neocosurHic || null,
    timelines: tl,
    coverage: { resp: h.respCoverage || null, nutr: h.nutrCoverage || null, iaas: h.iaasCoverage || null },
  };
}

export function preparedPatients(): MaquetaPatient[] {
  return maqueta.patients().map((p: any) => {
    p.hosp ??= {};
    maqueta.timelines.upgradeRecords(p);
    for (const [id, list] of Object.entries(LIST))
      for (const r of p.hosp[list] ?? []) maqueta.timelines.TIMELINES[id].normalize(r, p);
    maqueta.data.ensureCareFields(p, maqueta.engine.REF_DATE);
    return p;
  });
}
/* eslint-enable @typescript-eslint/no-explicit-any */
