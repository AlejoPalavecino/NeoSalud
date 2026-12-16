import { describe, expect, it } from "vitest";
import type { ClinicalRecord } from "./record";
import { correctedGa, correctedGaFact, fmtCorrectedGa } from "./unit";

// EG corregida (docs/13 PED-31): EG al nacer + días de vida. Casos ficticios.
const rec = (values: ClinicalRecord["values"], over: Partial<ClinicalRecord> = {}): ClinicalRecord =>
  ({
    code: "NEO-2026-000001",
    fullName: "RN Ficticio",
    sector: "UCI",
    status: "hospitalizado",
    dischargeDate: null,
    values,
    ...over,
  }) as ClinicalRecord;

const fmt = (r: ClinicalRecord, asOf: string) => {
  const c = correctedGa(r, asOf);
  return c && fmtCorrectedGa(c);
};

describe("EG corregida", () => {
  it("28+3 en su día 10 → 29+6", () => {
    expect(fmt(rec({ gaWeeks: 28, gaDays: 3, birthDate: "2026-11-01" }), "2026-11-11")).toBe("29+6");
  });
  it("el día del nacimiento es la EG al nacer", () => {
    expect(fmt(rec({ gaWeeks: 28, gaDays: 3, birthDate: "2026-11-01" }), "2026-11-01")).toBe("28+3");
  });
  it("cambio de semana: 28+6 más un día → 29+0", () => {
    expect(fmt(rec({ gaWeeks: 28, gaDays: 6, birthDate: "2026-11-01" }), "2026-11-02")).toBe("29+0");
  });
  it("sin días de EG: se cuenta desde +0 y se marca aproximada", () => {
    expect(fmt(rec({ gaWeeks: 30, gaDays: null, birthDate: "2026-11-01" }), "2026-11-04")).toBe("≈ 30+3");
  });
  it("sin EG o sin fecha de nacimiento no se calcula", () => {
    expect(correctedGa(rec({ gaWeeks: null, birthDate: "2026-11-01" }), "2026-11-04")).toBeNull();
    expect(correctedGa(rec({ gaWeeks: 30, birthDate: null }), "2026-11-04")).toBeNull();
  });
  it("egresado: se calcula al egreso", () => {
    const r = rec(
      { gaWeeks: 30, gaDays: 0, birthDate: "2026-11-01" },
      { status: "egresado", dischargeDate: "2026-11-08" },
    );
    expect(fmt(r, "2026-12-16")).toBe("31+0");
  });
});

describe("dato de la cabecera", () => {
  it("internado: «EG corregida 29+6»", () => {
    expect(correctedGaFact(rec({ gaWeeks: 28, gaDays: 3, birthDate: "2026-11-01" }), "2026-11-11")).toBe(
      "EG corregida 29+6",
    );
  });
  it("sin datos lo dice, sin inventar", () => {
    expect(correctedGaFact(rec({ gaWeeks: null, birthDate: "2026-11-01" }), "2026-11-11")).toBe(
      "EG corregida sin dato",
    );
  });
  it("egresado o con 44 semanas o más: no se muestra", () => {
    expect(
      correctedGaFact(
        rec({ gaWeeks: 30, gaDays: 0, birthDate: "2026-11-01" }, { status: "egresado" }),
        "2026-11-11",
      ),
    ).toBeNull();
    expect(
      correctedGaFact(rec({ gaWeeks: 40, gaDays: 0, birthDate: "2026-11-01" }), "2026-11-29"),
    ).toBeNull();
  });
});
