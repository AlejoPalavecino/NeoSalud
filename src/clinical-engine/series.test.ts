import { describe, expect, it } from "vitest";
import type { Values } from "@/clinical-schema";
import { TIMELINE_IDS } from "@/clinical-schema/timelines";
import type { ClinicalRecord } from "./record";
import { growthVelocities, type SeriesTable } from "./series";

// Velocidades de crecimiento. Los valores esperados están calculados a mano con la fórmula publicada
// (método exponencial): 1000 · ln(P2/P1) / días; talla y CC, en cm por semana. Paciente ficticio.

const rec = (values: Record<string, unknown> = {}): ClinicalRecord => ({
  code: "FICT-SER",
  fullName: "Paciente ficticio",
  sector: "UCI",
  status: "hospitalizado",
  dischargeDate: null,
  values: {
    birthDate: "2026-11-01",
    birthWeight: 1000,
    birthLength: 36,
    birthHc: 26,
    ...values,
  } as Values,
  diagnoses: [],
  dischargeDiagnoses: [],
  dxSnomed: {},
  dxCustom: {},
  indicationProfile: null,
  neocosurMort: null,
  neocosurHic: null,
  coverage: { resp: null, nutr: null, iaas: null },
  timelines: Object.fromEntries(TIMELINE_IDS.map((id) => [id, []])) as unknown as ClinicalRecord["timelines"],
  prior: {},
});
const D7 = "2026-11-08";
const D14 = "2026-11-15";
const velocities = (table: SeriesTable, values?: Record<string, unknown>) =>
  growthVelocities(rec(values), table);

describe("velocidades de crecimiento", () => {
  it("con todas las medidas, cada control se compara con el anterior", () => {
    const v = velocities({
      d7: { date: D7, weight: 1100, length: 37, hc: 26.5 },
      d14: { date: D14, weight: 1210, length: 38, hc: 27.2 },
    });
    expect(v.d7).toEqual({ gkgd: 13.6, gweek: 100, lweek: 1, hcweek: 0.5 }); // ln(1,1)/7
    expect(v.d14).toEqual({ gkgd: 13.6, gweek: 110, lweek: 1, hcweek: 0.7 });
  });

  it("un control solo con peso no acorta los días de la talla ni de la CC", () => {
    const v = velocities({
      d7: { date: D7, weight: 1100 },
      d14: { date: D14, weight: 1210, length: 38, hc: 27.4 },
    });
    expect(v.d7).toEqual({ gkgd: 13.6, gweek: 100 });
    // 2 cm y 1,4 cm en 14 días desde el nacimiento, no en 7.
    expect(v.d14).toEqual({ gkgd: 13.6, gweek: 110, lweek: 1, hcweek: 0.7 });
  });

  it("un control sin peso no acorta los días de la ganancia de peso", () => {
    const v = velocities({
      d7: { date: D7, length: 37, hc: 26.5 },
      d14: { date: D14, weight: 1200, length: 38, hc: 27 },
    });
    expect(v.d7).toEqual({ lweek: 1, hcweek: 0.5 });
    // 200 g en 14 días: 1000 · ln(1,2) / 14 = 13,0 g/kg/día y 100 g por semana.
    expect(v.d14).toEqual({ gkgd: 13, gweek: 100, lweek: 1, hcweek: 0.5 });
  });

  it("un control con fecha y sin medidas no cambia nada", () => {
    const d14 = { date: D14, weight: 1200, length: 38, hc: 27 };
    const v = velocities({ d7: { date: D7, weight: null, length: "", hc: undefined }, d14 });
    expect(v.d7).toEqual({});
    expect(v.d14).toEqual(velocities({ d14 }).d14);
  });

  it("sin la medida al nacer, se calcula desde el primer control que la trae", () => {
    const v = velocities(
      { d7: { date: D7, length: 37 }, d14: { date: D14, length: 38 } },
      { birthLength: null },
    );
    expect(v.d7).toEqual({});
    expect(v.d14).toEqual({ lweek: 1 });
  });

  it("sin fecha de nacimiento o el mismo día de la medida anterior, no hay velocidad", () => {
    const table = { d7: { date: D7, weight: 1100, length: 37, hc: 26.5 } };
    expect(velocities(table, { birthDate: null }).d7).toEqual({});
    expect(velocities({ ...table, d14: { date: D7, weight: 1150 } }).d14).toEqual({});
  });
});
