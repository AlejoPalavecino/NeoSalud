import { describe, expect, it } from "vitest";
import { isolationText, levelDays, levelLabel, levelMoveKind, normalizeLevel } from "./care-levels";

const LEVELS = [
  { id: "UCI", name: "UCI", description: "Unidad de Cuidados Intensivos", rank: 1 },
  { id: "UTI1", name: "UTI 1", description: "Terapia intermedia de alto requerimiento", rank: 2 },
  { id: "UTI2", name: "UTI 2", description: "Terapia intermedia de bajo requerimiento", rank: 3 },
  { id: "CE", name: "Cuidados especiales", description: "Cuidados especiales", rank: 4 },
];

describe("niveles de cuidado", () => {
  it("escalada hacia más complejidad, descenso hacia menos, ingreso sin nivel previo", () => {
    expect(levelMoveKind(null, "UCI", LEVELS)).toBe("Ingreso");
    expect(levelMoveKind("UTI2", "UCI", LEVELS)).toBe("Escalada");
    expect(levelMoveKind("UTI1", "CE", LEVELS)).toBe("Descenso");
  });

  it("días por nivel hasta hoy (internado) o hasta el egreso", () => {
    const levelHistory = [
      { date: "2026-11-01", level: "UCI", from: null, reason: "Ingreso" },
      { date: "2026-11-11", level: "UTI1", from: "UCI", reason: "Extubado" },
      { date: "2026-11-15", level: "UCI", from: "UTI1", reason: "Sepsis" },
      { date: "2026-11-20", level: "UTI2", from: "UCI", reason: "Mejoría" },
    ];
    expect(levelDays({ status: "hospitalizado", dischargeDate: null, levelHistory }, "2026-11-22")).toEqual({
      UCI: 15,
      UTI1: 4,
      UTI2: 2,
    });
    expect(
      levelDays({ status: "egresado", dischargeDate: "2026-11-21", levelHistory }, "2026-12-03"),
    ).toEqual({
      UCI: 15,
      UTI1: 4,
      UTI2: 1,
    });
    expect(levelDays({ status: "hospitalizado", dischargeDate: null }, "2026-11-22")).toEqual({});
  });

  it("etiqueta con descripción solo si agrega algo", () => {
    expect(levelLabel(LEVELS[1]!)).toBe("UTI 1 · Terapia intermedia de alto requerimiento");
    expect(levelLabel(LEVELS[3]!)).toBe("Cuidados especiales");
  });

  it("aislamiento: texto solo si está activo; el tipo sin dato no se inventa", () => {
    expect(isolationText({ active: true, type: "Contacto", reason: "KPC", since: "2026-11-01" })).toBe(
      "Aislamiento: contacto",
    );
    expect(isolationText({ active: true, type: null, reason: null, since: null })).toBe("Aislamiento");
    expect(isolationText({ active: false, type: "Gotas", reason: null, since: null })).toBe("");
  });

  it("planillas: código, nombre o sector viejo; Aislamiento no es un nivel", () => {
    expect(normalizeLevel("uti 1", LEVELS)?.id).toBe("UTI1");
    expect(normalizeLevel("Cuidados Especiales", LEVELS)?.id).toBe("CE");
    expect(normalizeLevel("UCIN", LEVELS)?.id).toBe("UCI");
    expect(normalizeLevel("Intermedios", LEVELS)?.id).toBe("UTI2");
    expect(normalizeLevel("Pre-alta", LEVELS)?.id).toBe("CE");
    expect(normalizeLevel("Aislamiento", LEVELS)).toBeUndefined();
    expect(normalizeLevel("  ", LEVELS)).toBeUndefined();
  });
});
