import { describe, expect, it } from "vitest";
import { computeStatistics, type StatsFilters } from "@/clinical-engine/statistics";
import { maqueta, preparedPatients, toRecord } from "./records";

// Contraste con la maqueta: indicadores con tricotomía para los 30 pacientes ficticios y varias
// combinaciones de filtros (fecha de corte de la maqueta: 2026-11-22).

const patients = preparedPatients();
const records = patients.map(toRecord);

const FILTERS: StatsFilters[] = [
  {},
  { gaGroup: "<28" },
  { gaGroup: "28-31" },
  { gaGroup: "32-36" },
  { gaGroup: ">=37" },
  { weightGroup: "<1000" },
  { weightGroup: "<1500" },
  { weightGroup: "1500-2499" },
  { weightGroup: ">=2500" },
  { outcome: "internados" },
  { outcome: "egresados" },
  { outcome: "fallecidos" },
  { outcome: "desenlace" },
  { sex: "F" },
  { sex: "M" },
  { from: "2026-09-01" },
  { to: "2026-08-31" },
  { from: "2026-08-01", to: "2026-10-31", gaGroup: "<28" },
  { isolation: "si" },
  { isolation: "no" },
  { sector: "UTI2", isolation: "si" },
];

describe("contraste con la maqueta: estadísticas", () => {
  it.each(FILTERS.map((f) => [JSON.stringify(f), f] as const))("filtros %s", (_name, f) => {
    const mine = computeStatistics(records, f, "2026-11-22");
    expect(mine).toEqual(maqueta.engine.computeStatistics(patients, f));
  });

  it("el filtro de aislamiento separa la cohorte (la prueba no es trivial)", () => {
    const n = (f: StatsFilters) => computeStatistics(records, f, "2026-11-22").total;
    expect(n({ isolation: "si" })).toBeGreaterThan(0);
    expect(n({ isolation: "si" }) + n({ isolation: "no" })).toBe(30);
  });

  it("hay casos en cada parte de la tricotomía (la prueba no es trivial)", () => {
    const s = computeStatistics(records, {}, "2026-11-22");
    expect(s.total).toBe(30);
    expect(s.dbp.yes + s.dbp.no).toBeGreaterThan(0);
    expect(s.dbp.na).toBeGreaterThan(0);
    expect(s.ropAny.missing + s.dbp.missing + s.nec.missing).toBeGreaterThan(0);
  });
});
