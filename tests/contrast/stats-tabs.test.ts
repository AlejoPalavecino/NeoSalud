import { describe, expect, it } from "vitest";
import type { SeriesTable } from "@/clinical-engine/series";
import type { StatsFilters } from "@/clinical-engine/statistics";
import { filterCohort } from "@/clinical-engine/statistics";
import {
  byGaTab,
  fmtFrac,
  infectionsTab,
  nutritionTab,
  patientRows,
  populationTab,
  respiratoryTab,
  type CohortRecord,
} from "@/clinical-engine/stats-tabs";
import { prepareLikeApp } from "./maqueta";
import { maqueta, preparedPatients, toRecord } from "./records";

// Contraste con la maqueta (maqueta/app.js statsTabHtml y statsPatientRows): los números de cada
// pestaña de Estadísticas, en los 30 pacientes ficticios y con varios filtros (corte 2026-11-22).
// Se porta aquí la parte de cálculo de app.js porque ese archivo depende del DOM. Los pacientes se
// preparan como la app de la maqueta (tablas seriadas y respuestas derivadas), igual que la cohorte
// de la base.

/* eslint-disable @typescript-eslint/no-explicit-any */
const REF_DATE = "2026-11-22";
const ENG = maqueta.engine;
const TL = maqueta.timelines;
const SECTORS = maqueta.data.SECTORS as { id: string; name: string; capacity: number; rank: number }[];
const patients = preparedPatients().map((p) => prepareLikeApp(maqueta, p));
const records: CohortRecord[] = patients.map((p: any) => ({
  ...toRecord(p),
  growth: (p.hosp.growthControls ?? {}) as SeriesTable,
}));
const isActive = (p: any) => p.status === "hospitalizado" || p.status === "ingreso_incompleto";
const median = (arr: any[]) => {
  const a = arr.filter((x) => x !== null && x !== undefined && !Number.isNaN(x)).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : Number(((a[m - 1] + a[m]) / 2).toFixed(1));
};
const frac = (a: number, b: number) =>
  b ? `${a}/${b} (${Math.round((a / b) * 1000) / 10}%)` : "Sin evaluables";
const sortedCounts = (items: any[]) => {
  const m: Record<string, number> = {};
  items.forEach((k) => {
    if (k) m[k] = (m[k] || 0) + 1;
  });
  return Object.entries(m)
    .sort((a, b) => b[1] - a[1])
    .map(([label, n]) => ({ label, n }));
};

const FILTERS: StatsFilters[] = [
  {},
  { gaGroup: "<28" },
  { weightGroup: "<1500" },
  { outcome: "egresados" },
  { outcome: "internados" },
  { from: "2026-09-01" },
  { sex: "F", origin: "Intramuros" },
  { isolation: "si" },
  { sector: "UCI", isolation: "no" },
];

describe("contraste con la maqueta: pestañas de Estadísticas", () => {
  it.each(FILTERS.map((f) => [JSON.stringify(f), f] as const))("filtros %s", (_n, f) => {
    const cohort = ENG.filterCohort(patients, f);
    const mine = filterCohort(records, f) as CohortRecord[];
    expect(mine.map((r) => r.code)).toEqual(cohort.map((p: any) => p.id));
    const ga = (p: any) => ENG.num(p.gaWeeks);
    const bw = (p: any) => ENG.num(p.birthWeight);

    // Población.
    const pop = populationTab(mine, REF_DATE, SECTORS);
    const knownGa = cohort.filter((p: any) => ga(p) !== null);
    const stays = cohort.filter((p: any) => !isActive(p)).map((p: any) => ENG.getPatientStayDays(p));
    expect(pop.preterm).toBe(knownGa.filter((p: any) => ga(p) < 37).length);
    expect(pop.gaBins.map((b) => b.n)).toEqual([
      knownGa.filter((p: any) => ga(p) < 24).length,
      knownGa.filter((p: any) => ga(p) >= 24 && ga(p) < 28).length,
      knownGa.filter((p: any) => ga(p) >= 28 && ga(p) < 32).length,
      knownGa.filter((p: any) => ga(p) >= 32 && ga(p) < 37).length,
      knownGa.filter((p: any) => ga(p) >= 37).length,
    ]);
    const knownWt = cohort.filter((p: any) => bw(p) !== null);
    expect(pop.wtBins.map((b) => b.n)).toEqual([
      knownWt.filter((p: any) => bw(p) < 1000).length,
      knownWt.filter((p: any) => bw(p) >= 1000 && bw(p) < 1500).length,
      knownWt.filter((p: any) => bw(p) >= 1500 && bw(p) < 2500).length,
      knownWt.filter((p: any) => bw(p) >= 2500).length,
    ]);
    expect(pop.sex.map((b) => b.n)).toEqual([
      cohort.filter((p: any) => p.sex === "F").length,
      cohort.filter((p: any) => p.sex === "M").length,
      cohort.filter((p: any) => !p.sex || p.sex === "I").length,
    ]);
    expect(pop.origin.map((b) => b.n)).toEqual([
      cohort.filter((p: any) => p.admission?.origin === "Intramuros").length,
      cohort.filter((p: any) => p.admission?.origin === "Derivado de otra institución").length,
    ]);
    expect(pop.stays).toEqual(
      stays.length
        ? {
            count: stays.length,
            mean: Number((stays.reduce((a: number, b: number) => a + b, 0) / stays.length).toFixed(1)),
            median: median(stays),
            min: Math.min(...stays),
            max: Math.max(...stays),
          }
        : null,
    );
    expect(pop.sectors.map((b) => b.n)).toEqual(
      SECTORS.map((s) => cohort.filter((p: any) => isActive(p) && p.sector === s.id).length),
    );
    // Niveles de cuidado (maqueta levelDays y paneles de Población).
    const days: Record<string, number> = {};
    for (const p of cohort) {
      const hist = p.levelHistory;
      const end = isActive(p) ? REF_DATE : p.dischargeDate || REF_DATE;
      hist.forEach((h: any, i: number) => {
        const to = i + 1 < hist.length ? hist[i + 1].date : end;
        days[h.level] =
          (days[h.level] ?? 0) + Math.max(0, Math.round((Date.parse(to) - Date.parse(h.date)) / 864e5));
      });
    }
    expect(pop.levels.days.map((b) => b.n)).toEqual(SECTORS.map((s) => days[s.id] ?? 0));
    const moves = cohort.flatMap((p: any) => p.levelHistory.filter((h: any) => h.from));
    const rank = (id: string) => SECTORS.find((s) => s.id === id)!.rank;
    expect([pop.levels.moves, pop.levels.escalations]).toEqual([
      moves.length,
      moves.filter((h: any) => rank(h.level) < rank(h.from)).length,
    ]);
    const iso = cohort.filter((p: any) => isActive(p) && p.isolation.active);
    expect(pop.levels.isolated).toBe(iso.length);
    expect(pop.levels.isolationByType).toEqual(
      maqueta.data.ISOLATION_TYPES.map((t: string) => ({
        label: t,
        n: iso.filter((p: any) => p.isolation.type === t).length,
      })).filter((b: any) => b.n),
    );

    // Respiratorio.
    const resp = respiratoryTab(mine, REF_DATE);
    const mr = cohort.map((p: any) => ({ p, r: ENG.deriveRespiratory(p) }));
    const withEvents = mr.filter((x: any) => x.r.eventCount);
    expect(resp.withEvents).toBe(withEvents.length);
    for (const s of resp.supports) {
      const k = { Oxígeno: "o2", CPAP: "cpap" }[s.label as "CPAP"] ?? null;
      if (!k) continue;
      const got = withEvents.filter((x: any) => x.r.totals[k] > 0);
      expect(fmtFrac(s.received)).toBe(frac(got.length, withEvents.length));
      expect(s.days).toBe(got.reduce((a: number, x: any) => a + x.r.totals[k], 0));
      expect(s.median).toBe(got.length ? median(got.map((x: any) => x.r.totals[k])) : null);
    }
    const surf = cohort.filter((p: any) => p.hosp.surfactant === "Sí" || p.hosp.surfactant === "No");
    expect(fmtFrac(resp.surfactant)).toBe(
      frac(surf.filter((p: any) => p.hosp.surfactant === "Sí").length, surf.length),
    );
    expect(resp.fio2Median).toBe(median(mr.map((x: any) => x.r.maxFio224)));
    const dbpPop = mr.filter((x: any) => ga(x.p) !== null && ga(x.p) < 32);
    expect(resp.jensen).toEqual(sortedCounts(dbpPop.map((x: any) => x.r.jensen)));

    // Infecciones.
    const inf = infectionsTab(mine);
    const eps = cohort.flatMap((p: any) => p.hosp.iaasEpisodes || []);
    expect(inf.episodes).toBe(eps.length);
    expect(inf.syndromes).toEqual(sortedCounts(eps.map((e: any) => e.syndrome)));
    expect(inf.germs).toEqual(
      sortedCounts(eps.map((e: any) => (e.germ === "Otro (detallar)" ? e.germOther || "Otro" : e.germ))),
    );
    expect(inf.earlyGerms).toEqual(sortedCounts(cohort.map((p: any) => p.hosp.earlySepsisGerm)));
    expect(inf.antibiotics).toEqual(sortedCounts(eps.flatMap((e: any) => [e.abx1, e.abx2])).slice(0, 8));

    // Nutrición.
    const nut = nutritionTab(mine, REF_DATE);
    const mn = cohort.map((p: any) => ENG.deriveNutrition(p));
    const npt = mn.filter((x: any) => x.nptDays > 0);
    expect(fmtFrac(nut.parenteral)).toBe(frac(npt.length, cohort.length));
    expect(nut.nptDaysMedian).toBe(npt.length ? median(npt.map((x: any) => x.nptDays)) : null);
    expect(nut.enteralStartMedian).toBe(median(mn.map((x: any) => x.enteralStartDay)));
    expect(nut.day100ccMedian).toBe(median(mn.map((x: any) => x.day100cc)));
    expect(fmtFrac(nut.humanMilk)).toBe(
      frac(
        mn.filter((x: any) => x.startedHumanMilk === true).length,
        mn.filter((x: any) => x.startedHumanMilk !== null).length,
      ),
    );
    const gains = cohort
      .map((p: any) => TL.growthVelocities(p).d28?.gkgd ?? null)
      .filter((x: any) => x !== null);
    expect(nut.gains?.count ?? 0).toBe(gains.length);
    if (gains.length) expect(nut.gains?.median).toBe(median(gains));
    const alive = cohort.filter((p: any) => p.status === "egresado");
    expect(nut.feeding).toEqual(sortedCounts(alive.map((p: any) => p.discharge.feeding || "Sin consignar")));
    expect(nut.necSurgery).toBe(cohort.filter((p: any) => p.hosp.necSurgery === "Sí").length);

    // Morbilidad por EG.
    const byGa = byGaTab(mine, REF_DATE);
    const groups: [string, (g: number) => boolean][] = [
      ["< 28 sem", (g) => g < 28],
      ["28–31+6", (g) => g >= 28 && g < 32],
      ["32–36+6", (g) => g >= 32 && g < 37],
      ["≥ 37 sem", (g) => g >= 37],
    ];
    groups.forEach(([, fn], i) => {
      const sub = cohort.filter((p: any) => ga(p) !== null && fn(ga(p)));
      expect(byGa.groups[i]!.n).toBe(sub.length);
      expect(byGa.groups[i]!.stats).toEqual(ENG.statisticsFor(sub));
    });

    // Pacientes.
    const rows = patientRows(mine, REF_DATE);
    expect(rows.map(({ code, ...r }) => ({ id: code, ...r }))).toEqual(
      cohort.map((p: any) => {
        const r = ENG.deriveRespiratory(p);
        const late = (p.hosp.iaasEpisodes || []).some((e: any) => e.syndrome === "Sepsis");
        return {
          id: p.id,
          name: p.fullName,
          ga: ENG.fmtGa(p.gaWeeks, p.gaDays, "—"),
          weight: ENG.fmtWeight(p.birthWeight, "—"),
          sex: p.sex === "F" ? "F" : p.sex === "M" ? "M" : "—",
          admit: ENG.fmtDate(p.admitDate) || "—",
          days: ENG.getPatientStayDays(p),
          status: p.status,
          dbp:
            r.hasDbp === true
              ? "Sí"
              : r.hasDbp === false
                ? "No"
                : r.hasDbp === "na"
                  ? "No aplica"
                  : "Pendiente",
          late: late ? "Sí" : p.hosp.iaasCoverage === "completa" ? "No" : "Sin confirmar",
          nec: p.hosp.nec || "Sin dato",
        };
      }),
    );
  });

  it("la cohorte tiene casos en cada pestaña (la prueba no es trivial)", () => {
    expect(infectionsTab(records).episodes).toBeGreaterThan(0);
    expect(nutritionTab(records, REF_DATE).gains).not.toBeNull();
    expect(respiratoryTab(records, REF_DATE).jensen.length).toBeGreaterThan(1);
    expect(populationTab(records, REF_DATE, SECTORS).stays).not.toBeNull();
  });
});
/* eslint-enable @typescript-eslint/no-explicit-any */
