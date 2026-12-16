import { describe, expect, it } from "vitest";
import {
  admissionSnapshot,
  carryOverCompletedFields,
  computeDraftDiff,
  generateAdmissionDraft,
  hasRespiratorySupport,
  pendingPlaceholders,
  resolveIndications,
  supplementsLine,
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
  timelines: {
    resp: [],
    nutr: [],
    iaas: [],
    cath: [],
    tx: [],
    rop: [],
    surg: [],
    dxResp: [],
    dxCardio: [],
    dxInfec: [],
    dxNeuro: [],
    dxMetab: [],
    cardio: [],
    neuroimg: [],
    metab: [],
  },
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

describe("indicaciones: modelo por nivel y complementos (docs/11 PED-04)", () => {
  const T = [
    { id: "b-uci", kind: "base", levels: ["UCI"], name: "Modelo UCI", text: "Línea UCI" },
    { id: "b-uti", kind: "base", levels: ["UTI1", "UTI2"], name: "Modelo UTI", text: "Línea UTI" },
    { id: "b-bas", kind: "base", levels: ["CE"], name: "Modelo Básico", text: "Línea básica" },
    { id: "a-resp", kind: "addon", requires: "respSupport", name: "Respiratorio", text: "Línea resp" },
    { id: "a-ict", kind: "addon", name: "Ictericia", text: "Línea 1 ictericia\nLínea 2 ictericia" },
  ];
  const withResp = (modality: string) => ({
    ...blank.timelines,
    resp: [{ id: "r1", day: 0, modality }],
  });

  it("sin elegir, el modelo es el del nivel actual; elegido, manda el elegido", () => {
    expect(resolveIndications({ ...blank, sector: "UTI2" }, T).base?.id).toBe("b-uti");
    expect(resolveIndications({ ...blank, sector: "UTI2" }, T).fromLevel).toBe(true);
    const chosen = resolveIndications({ ...blank, sector: "UTI2", indicationProfile: "b-bas" }, T);
    expect([chosen.base?.id, chosen.fromLevel]).toEqual(["b-bas", false]);
    expect(resolveIndications(blank, T).base).toBeNull();
  });

  it("Respiratorio solo con soporte: línea respiratoria actual o, sin línea, la recepción", () => {
    const addons = ["a-resp", "a-ict"];
    const none = resolveIndications({ ...blank, sector: "UCI", indicationAddons: addons }, T);
    expect([none.respSupport, none.addons.map((a) => a.id)]).toEqual([false, ["a-ict"]]);
    const cpap = { ...blank, sector: "UCI", indicationAddons: addons, timelines: withResp("CPAP") };
    expect(resolveIndications(cpap, T).addons.map((a) => a.id)).toEqual(["a-resp", "a-ict"]);
    expect(hasRespiratorySupport({ ...blank, timelines: withResp("AA") })).toBe(false);
    expect(hasRespiratorySupport({ ...blank, values: { drCpap: "Sí" } })).toBe(true);
    expect(hasRespiratorySupport({ ...blank, values: { maxO2Delivery: 21 } })).toBe(false);
    expect(hasRespiratorySupport({ ...blank, values: { maxO2Delivery: 40 } })).toBe(true);
  });

  it("el borrador suma el modelo y después los complementos, con el encabezado", () => {
    const rec = { ...blank, sector: "CE", indicationAddons: ["a-ict"] };
    const text = generateAdmissionDraft(rec, { ...opts, templates: T });
    expect(text).toContain(
      "6. INDICACIONES DE INGRESO · Modelo Básico + Ictericia\n1. Línea básica\n2. Línea 1 ictericia\n3. Línea 2 ictericia",
    );
  });

  it("los complementos entran en el desfasaje del borrador", () => {
    const before = admissionSnapshot({ ...blank, values: { sex: "F" } });
    const after = admissionSnapshot({ ...blank, values: { sex: "F" }, indicationAddons: ["a-ict"] });
    expect(computeDraftDiff(before, after)).toEqual([
      {
        field: "indicationAddons",
        label: "Complementos de indicaciones",
        prev: "Sin responder",
        curr: "a-ict",
      },
    ]);
  });
});

describe("suplementos en la epicrisis (docs/13 PED-25)", () => {
  it("solo los registrados, con su día de inicio; vacío no es 0", () => {
    expect(supplementsLine({ ironDay: 28, vitAcdDay: 14, calciumDay: null })).toBe(
      "Suplementos: hierro (DDV 28), vitaminas A-C-D (DDV 14).",
    );
  });
  it("sin ninguno, lo dice", () => {
    expect(supplementsLine({})).toBe("Suplementos: sin inicio registrado.");
  });
});
