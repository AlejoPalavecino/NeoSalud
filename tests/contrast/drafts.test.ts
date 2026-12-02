import { describe, expect, it } from "vitest";
import { generateAdmissionDraft, generateEpicrisisDraft } from "@/clinical-engine/drafts";
import type { ClinicalRecord } from "@/clinical-engine/record";
import { normalizeRecord } from "@/clinical-engine/timelines";
import type { TimelineId } from "@/clinical-schema/timelines";
import { loadMaqueta, toValues, type MaquetaPatient } from "./maqueta";

// Contraste con la maqueta: borradores de ingreso y epicrisis de los 30 pacientes ficticios, línea por
// línea. Se excluyen solo las líneas que difieren a propósito: tamaño al nacer (Fenton e Intergrowth
// con tablas aproximadas en la maqueta) y CRIB II (puntaje aditivo aproximado en la maqueta).

const maqueta = loadMaqueta();
const LIST: Record<TimelineId, string> = {
  resp: "respEvents",
  nutr: "nutrEvents",
  iaas: "iaasEpisodes",
  cath: "catheters",
  tx: "transfusions",
  rop: "ropExams",
  surg: "surgeries",
};
const DELIBERATE = /^(Fenton 2025:|Intergrowth-21st:|Score CRIB II:)/;

/* eslint-disable @typescript-eslint/no-explicit-any */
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
    status: p.status,
    dischargeDate: p.dischargeDate || null,
    values: toValues(p),
    diagnoses: a.diagnoses ?? [],
    dischargeDiagnoses: d.diagnoses ?? [],
    dxSnomed: a.dxSnomed ?? {},
    dxCustom: a.dxCustom ?? {},
    indicationProfile: a.indicationProfile || null,
    neocosurMort: a.neocosurMort || null,
    neocosurHic: a.neocosurHic || null,
    timelines: tl,
    coverage: { resp: h.respCoverage || null, nutr: h.nutrCoverage || null, iaas: h.iaasCoverage || null },
  };
}

const patients = maqueta.patients().map((p: any) => {
  p.hosp ??= {};
  maqueta.timelines.upgradeRecords(p);
  for (const [id, list] of Object.entries(LIST))
    for (const r of p.hosp[list] ?? []) maqueta.timelines.TIMELINES[id].normalize(r, p);
  return p;
});
const templates = maqueta.data.INDICATION_TEMPLATES;
const lines = (t: string) => t.split("\n").filter((l) => !DELIBERATE.test(l));

describe("contraste con la maqueta: borradores", () => {
  it.each(patients.map((p: any) => [p.id, p] as const))("%s", (_id, p: any) => {
    const rec = toRecord(p);
    const adm = generateAdmissionDraft(rec, {
      templates,
      institution: { kaiserVersion: "2024", eosIncidence: 0.5 },
    });
    expect(lines(adm)).toEqual(lines(maqueta.engine.generateAdmissionDraft(p, templates)));
    expect(lines(generateEpicrisisDraft(rec, "2026-11-22"))).toEqual(
      lines(maqueta.engine.generateEpicrisisDraft(p)),
    );
  });
});
/* eslint-enable @typescript-eslint/no-explicit-any */
