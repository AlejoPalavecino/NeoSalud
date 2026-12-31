import { describe, expect, it } from "vitest";
import { growthVelocities, seriesRows, type SeriesTable } from "@/clinical-engine/series";
import { prepareLikeApp } from "./maqueta";
import { maqueta, toRecord } from "./records";

// Contraste con la maqueta (maqueta/app.js seriesHtml y timelines.js growthVelocities): filas que
// existen, día esperado, filas futuras, aviso fuera de ventana y velocidades de crecimiento.
// Se suma un paciente con un control quincenal fuera de la ventana para cubrir el aviso.

/* eslint-disable @typescript-eslint/no-explicit-any */
const REF_DATE = "2026-11-22";
const TL = maqueta.timelines;
const ENG = maqueta.engine;

function mRows(which: "growth" | "labs", p: any) {
  const cfg = which === "growth" ? TL.GROWTH : TL.LABS;
  const data = p.hosp[cfg.store] || {};
  const stay = ENG.getPatientStayDays(p);
  return cfg.rows
    .map((r: any) => ({ ...r, t: r.target(p) }))
    .filter((r: any) => r.t !== null)
    .map((r: any) => {
      const c = data[r.id] || {};
      let warn: string | null = null;
      if (cfg.window && c.date) {
        const delta = TL.dayOf(p, c.date) - r.t;
        if (Math.abs(delta) > cfg.window)
          warn = `Tomado el día ${TL.dayOf(p, c.date)}: fuera de la ventana ± ${cfg.window} días`;
      }
      return {
        id: r.id,
        label: r.label,
        target: r.t,
        expectedDate: TL.isoOf(p, r.t),
        future: r.t > stay && !c.date,
        outOfWindow: warn,
      };
    });
}

const patients = maqueta.patients().map((p: any) => prepareLikeApp(maqueta, p));
// Control quincenal fuera de ventana en un prematuro (dato ficticio para cubrir el aviso).
const preterm = patients.find((p: any) => Number(p.gaWeeks) < 30 && p.birthDate)!;
preterm.hosp.biweeklyControls = {
  d15: { date: TL.isoOf(preterm, 22), hto: 30 },
  d30: { date: TL.isoOf(preterm, 33), hto: 31 },
};

describe("contraste con la maqueta: tablas seriadas", () => {
  it.each(patients.map((p: any) => [p.id, p] as const))("%s", (_id, p: any) => {
    const rec = toRecord(p);
    const growth = (p.hosp.growthControls ?? {}) as SeriesTable;
    const labs = (p.hosp.biweeklyControls ?? {}) as SeriesTable;
    expect(seriesRows("growth", rec, growth, REF_DATE)).toEqual(mRows("growth", p));
    expect(seriesRows("labs", rec, labs, REF_DATE)).toEqual(mRows("labs", p));
    expect(growthVelocities(rec, growth)).toEqual(TL.growthVelocities(p));
  });

  // Los pacientes de la demo siempre traen el peso: se vacía una medida por vez en el control del día 14.
  it.each(["weight", "length", "hc"])("velocidades con un control intermedio sin %s", (key) => {
    const cases = patients.filter((p: any) => p.hosp.growthControls?.d14 && p.hosp.growthControls?.d28);
    expect(cases.length).toBeGreaterThan(0);
    for (const p of cases as any[]) {
      const table = structuredClone(p.hosp.growthControls);
      delete table.d14[key];
      const other = { ...p, hosp: { ...p.hosp, growthControls: table } };
      expect(growthVelocities(toRecord(p), table as SeriesTable)).toEqual(TL.growthVelocities(other));
    }
  });

  it("el control fuera de la ventana de ± 4 días se avisa", () => {
    const rows = seriesRows("labs", toRecord(preterm), preterm.hosp.biweeklyControls, REF_DATE);
    expect(rows.find((r) => r.id === "d15")!.outOfWindow).toBe(
      "Tomado el día 22: fuera de la ventana ± 4 días",
    );
    expect(rows.find((r) => r.id === "d30")!.outOfWindow).toBeNull();
  });
});
/* eslint-enable @typescript-eslint/no-explicit-any */
