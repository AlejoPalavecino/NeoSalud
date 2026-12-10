import { num } from "./format";
import { deriveCardio, deriveNeuroImaging } from "./event-systems";
import {
  deriveCatheters,
  deriveRespiratory,
  deriveRopWorst,
  stayDays,
  type Coverage,
  type RespEvent,
} from "./hospitalization";
import { stayInput } from "./drafts";
import type { ClinicalRecord } from "./record";

// Estadísticas con tricotomía (RF-14, portadas de maqueta/engine.js computeStatistics).
// Cada indicador separa: dato (sí / no), «no aplica» (fuera de riesgo) y «sin dato» (en riesgo
// pero sin registro: deuda de registro). La tasa usa solo los pacientes con dato.

export type StatsFilters = {
  /** Período por fecha de ingreso a la unidad (inclusive). */
  from?: string;
  to?: string;
  outcome?: "all" | "internados" | "egresados" | "fallecidos" | "desenlace";
  sex?: "all" | "F" | "M" | "I";
  origin?: string;
  /** Nivel de cuidados actual. */
  sector?: string;
  /** Aislamiento actual (maqueta: «si» / «no»). */
  isolation?: "all" | "si" | "no";
  gaGroup?: "all" | "<28" | "28-31" | "32-36" | ">=37";
  weightGroup?: "all" | "<1000" | "<1500" | "1500-2499" | ">=2500";
};

const isActive = (r: ClinicalRecord) => r.status === "hospitalizado" || r.status === "ingreso_incompleto";

export function filterCohort(records: readonly ClinicalRecord[], f: StatsFilters = {}): ClinicalRecord[] {
  return records.filter((r) => {
    const v = r.values;
    const admit = (v.admitDate as string) || null;
    if (f.from && (!admit || admit < f.from)) return false;
    if (f.to && (!admit || admit > f.to)) return false;
    if (f.outcome && f.outcome !== "all") {
      if (f.outcome === "internados" && !isActive(r)) return false;
      if (f.outcome === "egresados" && r.status !== "egresado") return false;
      if (f.outcome === "fallecidos" && r.status !== "fallecido") return false;
      if (f.outcome === "desenlace" && isActive(r)) return false;
    }
    if (f.sex && f.sex !== "all" && v.sex !== f.sex) return false;
    if (f.origin && f.origin !== "all" && v.origin !== f.origin) return false;
    if (f.sector && f.sector !== "all" && r.sector !== f.sector) return false;
    if (f.isolation === "si" && !r.isolation?.active) return false;
    if (f.isolation === "no" && r.isolation?.active) return false;
    if (f.gaGroup && f.gaGroup !== "all") {
      const ga = num(v.gaWeeks);
      if (ga === null) return false;
      if (f.gaGroup === "<28" && !(ga < 28)) return false;
      if (f.gaGroup === "28-31" && !(ga >= 28 && ga <= 31)) return false;
      if (f.gaGroup === "32-36" && !(ga >= 32 && ga <= 36)) return false;
      if (f.gaGroup === ">=37" && !(ga >= 37)) return false;
    }
    if (f.weightGroup && f.weightGroup !== "all") {
      const w = num(v.birthWeight);
      if (w === null) return false;
      if (f.weightGroup === "<1000" && !(w < 1000)) return false;
      if (f.weightGroup === "<1500" && !(w < 1500)) return false;
      if (f.weightGroup === "1500-2499" && !(w >= 1500 && w < 2500)) return false;
      if (f.weightGroup === ">=2500" && !(w >= 2500)) return false;
    }
    return true;
  });
}

/** true = caso, false = sin el evento, "na" = fuera de riesgo, null = sin dato. */
export type Outcome = boolean | "na" | null;

export type Tally = {
  yes: number;
  no: number;
  /** En riesgo sin dato: deuda de registro. */
  missing: number;
  /** Fuera de riesgo: no aplica. */
  na: number;
  denom: number;
  /** % sobre los que tienen dato; null si nadie tiene dato. */
  rate: number | null;
};

export function tally(records: readonly ClinicalRecord[], fn: (r: ClinicalRecord) => Outcome): Tally {
  let yes = 0;
  let no = 0;
  let missing = 0;
  let na = 0;
  for (const r of records) {
    const res = fn(r);
    if (res === true) yes++;
    else if (res === false) no++;
    else if (res === "na") na++;
    else missing++;
  }
  const denom = yes + no;
  return { yes, no, missing, na, denom, rate: denom > 0 ? Number(((yes / denom) * 100).toFixed(1)) : null };
}

const rate1000 = (events: number, days: number) =>
  days ? Number(((events / days) * 1000).toFixed(1)) : null;

export function computeStatistics(records: readonly ClinicalRecord[], filters: StatsFilters, asOf: string) {
  const filtered = filterCohort(records, filters);
  const resp = (r: ClinicalRecord) =>
    deriveRespiratory(
      r.timelines.resp as unknown as RespEvent[],
      r.coverage.resp as Coverage,
      stayInput(r, asOf),
    );
  const rop = (r: ClinicalRecord) =>
    deriveRopWorst(r.timelines.rop as never, r.values.gaWeeks, r.values.birthWeight);

  const ropOutcome = (r: ClinicalRecord, severe: boolean): Outcome => {
    const x = rop(r);
    if (x.inRisk === null) return null;
    if (!x.inRisk) return "na";
    if (x.worstStage === null || x.worstStage === undefined) return null;
    return severe ? x.worstStage >= 3 || Boolean(x.treated) : x.worstStage >= 1;
  };

  // Ecografía cerebral: si hay resultado cuenta; si no, ≥ 34 semanas queda fuera de riesgo y el resto
  // (o sin EG) es deuda de registro. Sobre todas las ecografías de la cronología (D18), no la peor.
  const cranialUs = (r: ClinicalRecord, key: "hiv" | "hivSevere"): Outcome => {
    const v = deriveNeuroImaging(r)[key];
    if (v) return v === "Sí";
    const ga = num(r.values.gaWeeks);
    return ga !== null && ga >= 34 ? "na" : null;
  };
  const yesNo = (v: unknown): Outcome => (v === "Sí" ? true : v === "No" ? false : null);
  const lateIaas = (r: ClinicalRecord) =>
    r.timelines.iaas.filter((e) => !/precoz/i.test(String(e.syndrome ?? "")));

  const knownOutcome = filtered.filter((r) => r.status === "egresado" || r.status === "fallecido");
  const deceased = filtered.filter((r) => r.status === "fallecido").length;
  const dischargedAlive = filtered.filter((r) => r.status === "egresado");

  let totalCatheterDays = 0;
  let clabsiEvents = 0;
  let totalVentDays = 0;
  let navEvents = 0;
  for (const r of filtered) {
    totalCatheterDays += deriveCatheters(r.timelines.cath as never, stayInput(r, asOf)).totalDays;
    totalVentDays += resp(r).ventDays;
    for (const ep of r.timelines.iaas) {
      if (ep.catheterRelated === "Sí") clabsiEvents++;
      if (/neumonía|nav/i.test(String(ep.syndrome ?? ""))) navEvents++;
    }
  }

  return {
    total: filtered.length,
    knownOutcomeCount: knownOutcome.length,
    deceased,
    stillHosp: filtered.filter(isActive).length,
    mortalityRate: knownOutcome.length ? Number(((deceased / knownOutcome.length) * 100).toFixed(1)) : null,
    dbp: tally(filtered, (r) => resp(r).hasDbp),
    ropAny: tally(filtered, (r) => ropOutcome(r, false)),
    ropSevere: tally(filtered, (r) => ropOutcome(r, true)),
    hivAny: tally(filtered, (r) => cranialUs(r, "hiv")),
    hivSevere: tally(filtered, (r) => cranialUs(r, "hivSevere")),
    nec: tally(filtered, (r) => yesNo(r.values.nec)),
    // DAP: entre los que tuvieron al menos un ecocardiograma en la cronología.
    dap: tally(filtered, (r) => {
      const cv = deriveCardio(r);
      if (cv.echoCount) return cv.dap === "Sí" ? true : cv.dap === "No" ? false : null;
      const ga = num(r.values.gaWeeks);
      return ga !== null && ga >= 35 ? "na" : null;
    }),
    iaas: tally(filtered, (r) => {
      if (r.coverage.iaas !== "completa" && !r.timelines.iaas.length) return null;
      return lateIaas(r).length > 0;
    }),
    earlySepsis: tally(filtered, (r) => yesNo(r.values.earlySepsis)),
    lateSepsis: tally(filtered, (r) => {
      if (lateIaas(r).some((e) => /sepsis|bacteriemia/i.test(String(e.syndrome ?? "")))) return true;
      return r.coverage.iaas === "completa" ? false : null;
    }),
    totalCatheterDays,
    clabsiEvents,
    clabsiRate1000: rate1000(clabsiEvents, totalCatheterDays),
    totalVentDays,
    navEvents,
    navRate1000: rate1000(navEvents, totalVentDays),
    dischargedAliveCount: dischargedAlive.length,
    lmeAtDischarge: dischargedAlive.filter((r) => /exclusiva/i.test(String(r.values.feeding ?? ""))).length,
    avgStay: dischargedAlive.length
      ? Number(
          (
            dischargedAlive.reduce((acc, r) => acc + stayDays(stayInput(r, asOf)), 0) / dischargedAlive.length
          ).toFixed(1),
        )
      : null,
  };
}

export type Statistics = ReturnType<typeof computeStatistics>;
