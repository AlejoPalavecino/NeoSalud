import { describe, expect, it } from "vitest";
import {
  admissionSnapshot,
  carryOverCompletedFields,
  computeDraftDiff,
  generateAdmissionDraft,
  pendingPlaceholders,
} from "./drafts";
import type { ClinicalRecord } from "./record";

const blank: ClinicalRecord = {
  code: "NEO-2026-000001",
  fullName: "RN de Prueba",
  sector: null,
  status: "ingreso_incompleto",
  dischargeDate: null,
  values: { sex: "F" },
  diagnoses: [],
  dischargeDiagnoses: [],
  dxSnomed: {},
  dxCustom: {},
  indicationProfile: null,
  neocosurMort: null,
  neocosurHic: null,
  timelines: { resp: [], nutr: [], iaas: [], cath: [], tx: [], rop: [], surg: [] },
  coverage: { resp: null, nutr: null, iaas: null },
};
const opts = { templates: [], institution: { kaiserVersion: "2024" as const, eosIncidence: 0.5 } };

describe("borrador de ingreso sin datos", () => {
  const text = generateAdmissionDraft(blank, opts);
  it("no afirma normalidad: informa lo no registrado", () => {
    expect(text).toContain("Edad materna: Sin responder");
    expect(text).toContain("No se consignaron las condiciones de la transición");
    expect(text).toContain("edad gestacional sin responder");
    expect(text).not.toMatch(/normal/i);
  });
  it("deja el examen físico para completar y eso impide firmar", () => {
    expect(pendingPlaceholders(text)).toEqual([
      "Estado general y piel",
      "Respiratorio",
      "Cardiovascular",
      "Abdomen",
      "Neurológico",
      "Genitales",
    ]);
  });
});

describe("desfasaje y regeneración", () => {
  it("detecta qué cambió desde el borrador, con valor anterior y nuevo", () => {
    const before = admissionSnapshot({ ...blank, values: { sex: "F", tempC: 36.2 } });
    const after = admissionSnapshot({ ...blank, values: { sex: "F", tempC: 35.4 }, diagnoses: ["P22.0"] });
    expect(computeDraftDiff(before, after)).toEqual([
      { field: "tempC", label: "Temperatura al ingreso (°C)", prev: "36.2", curr: "35.4" },
      { field: "diagnoses", label: "Diagnósticos de ingreso", prev: "Sin responder", curr: "P22.0" },
    ]);
    expect(computeDraftDiff(null, after)).toEqual([]);
  });
  it("al regenerar conserva lo que el médico ya completó", () => {
    const prev = "Respiratorio: sin dificultad\nAbdomen: _____";
    const next = "Respiratorio: _____\nAbdomen: _____\nNeurológico: _____";
    expect(carryOverCompletedFields(prev, next)).toBe(
      "Respiratorio: sin dificultad\nAbdomen: _____\nNeurológico: _____",
    );
  });
});
