import { describe, expect, it } from "vitest";
import { igVeryPreterm, normalCdf, sizeForGestationalAge } from "./growth";

// Filas de las tablas oficiales de z-score INTERGROWTH-21st muy prematuros (intergrowth21.com,
// grow_verypreterm-zs-*_table.pdf, consultadas el 02/12/2026). Columnas: z = −3 … +3.
const Z = [-3, -2, -1, 0, 1, 2, 3];
const OFFICIAL = [
  { metric: "weight", sex: "M", ga: [24, 0], values: [0.36, 0.43, 0.53, 0.64, 0.77, 0.94, 1.14], kg: true },
  { metric: "weight", sex: "M", ga: [28, 0], values: [0.6, 0.73, 0.88, 1.07, 1.3, 1.58, 1.92], kg: true },
  { metric: "weight", sex: "M", ga: [32, 0], values: [0.98, 1.18, 1.44, 1.74, 2.11, 2.56, 3.11], kg: true },
  { metric: "length", sex: "F", ga: [24, 0], values: [24.0, 26.6, 29.2, 31.8, 34.4, 37.0, 39.6] },
  { metric: "length", sex: "F", ga: [28, 0], values: [29.1, 31.7, 34.3, 36.9, 39.5, 42.1, 44.7] },
  { metric: "length", sex: "F", ga: [32, 0], values: [34.1, 36.7, 39.3, 41.9, 44.5, 47.1, 49.7] },
  { metric: "hc", sex: "M", ga: [24, 0], values: [17.7, 19.2, 20.8, 22.3, 23.9, 25.5, 27.0] },
  { metric: "hc", sex: "M", ga: [28, 0], values: [21.2, 22.8, 24.3, 25.9, 27.5, 29.0, 30.6] },
  { metric: "hc", sex: "M", ga: [32, 0], values: [24.8, 26.3, 27.9, 29.4, 31.0, 32.6, 34.1] },
] as const;

describe("INTERGROWTH-21st muy prematuros contra las tablas oficiales", () => {
  for (const row of OFFICIAL) {
    it(`${row.metric} ${row.sex} ${row.ga.join("+")}`, () => {
      row.values.forEach((v, i) => {
        const value = "kg" in row ? v * 1000 : v;
        const r = igVeryPreterm(row.metric, row.ga[0], row.ga[1], row.sex, value);
        if (r.status !== "ok") throw new Error(r.status);
        // La tabla redondea a 2 decimales (kg) o 1 decimal (cm): tolerancia en z acorde.
        expect(Math.abs(r.z - Z[i]!), `z ${Z[i]}: ${r.z}`).toBeLessThan("kg" in row ? 0.12 : 0.04);
      });
    });
  }
});

describe("no inventa datos y respeta el rango", () => {
  it("fuera de 24+0 a 32+6", () => {
    expect(igVeryPreterm("weight", 23, 6, "M", 600).status).toBe("out_of_range");
    expect(igVeryPreterm("weight", 33, 0, "M", 2000).status).toBe("out_of_range");
    expect(igVeryPreterm("weight", 32, 6, "M", 1800).status).toBe("ok");
  });
  it("faltantes, incluido el sexo indeterminado", () => {
    expect(igVeryPreterm("weight", 28, "", "I", "")).toEqual({
      status: "missing",
      missing: ["días de EG", "sexo (masculino o femenino)", "peso (g)"],
    });
  });
  it("percentil y clasificación", () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(-1.2815516)).toBeCloseTo(0.1, 5);
    expect(sizeForGestationalAge(9.9)).toBe("PEG");
    expect(sizeForGestationalAge(50)).toBe("AEG");
    expect(sizeForGestationalAge(90.1)).toBe("GEG");
  });
});
