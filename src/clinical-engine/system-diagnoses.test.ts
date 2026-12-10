import { describe, expect, it } from "vitest";
import { catalogMatch } from "@/reference-data/diagnoses";
import { DX_SYSTEMS, TIMELINES } from "@/clinical-schema/timelines";
import { computeDraftDiff, epicrisisSnapshot, generateEpicrisisDraft, systemDiagnoses } from "./drafts";
import type { ClinicalRecord } from "./record";
import { normalizeRecord } from "./timelines";

// Diagnósticos por sistema (MEC-A, docs/12 PED-12 y PED-17, D10). Casos ficticios.

const BIRTH = "2026-11-01";
const dx = (id: "dxResp" | "dxCardio" | "dxInfec" | "dxNeuro", date: string, text: string, k = 0) =>
  normalizeRecord(id, { id: `${id}-${k}`, date, dx: text, notes: "Observación ficticia" }, BIRTH);

const base: ClinicalRecord = {
  code: "NEO-2026-000001",
  fullName: "RN de Prueba",
  sector: "UCI",
  status: "hospitalizado",
  dischargeDate: null,
  values: { sex: "F", birthDate: BIRTH },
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

describe("catálogo de diagnósticos", () => {
  it("reconoce la descripción, «código · descripción» y el código, sin tildes ni mayúsculas", () => {
    expect(catalogMatch("Encefalopatía hipóxico-isquémica del recién nacido")?.code).toBe("P91.6");
    expect(catalogMatch("  encefalopatia HIPOXICO-isquemica   del recien nacido ")?.code).toBe("P91.6");
    expect(catalogMatch("P91.6 · Encefalopatía hipóxico-isquémica del recién nacido")?.code).toBe("P91.6");
    expect(catalogMatch("p91.6")?.code).toBe("P91.6");
  });
  it("sin coincidencia exacta es texto libre (no adivina un código)", () => {
    expect(catalogMatch("Convulsiones neonatales")).toBeNull();
    expect(catalogMatch("Encefalopatía")).toBeNull();
    expect(catalogMatch("")).toBeNull();
    expect(catalogMatch(null)).toBeNull();
  });
  it("las sugerencias de cada pestaña son del catálogo o texto libre, nunca un código inventado", () => {
    for (const [id] of DX_SYSTEMS)
      for (const sg of TIMELINES[id].suggestions ?? []) {
        const r = normalizeRecord(id, { id: "x", date: BIRTH, dx: sg }, BIRTH);
        const m = catalogMatch(sg);
        expect(r.cie).toBe(m ? m.code : null);
      }
  });
});

describe("normalización del registro", () => {
  it("el sistema lo fija la cronología y los códigos salen del catálogo", () => {
    const r = dx("dxNeuro", "2026-11-03", "encefalopatia hipoxico-isquemica del recien nacido");
    expect(r).toMatchObject({
      day: 2,
      system: "Neurológico",
      dx: "Encefalopatía hipóxico-isquémica del recién nacido",
      cie: "P91.6",
    });
  });
  it("texto libre: sin códigos", () => {
    const r = dx("dxNeuro", "2026-11-03", "Convulsiones neonatales");
    expect(r).toMatchObject({
      system: "Neurológico",
      dx: "Convulsiones neonatales",
      cie: null,
      snomed: null,
    });
  });
});

describe("agrupado por sistema", () => {
  it("sin diagnósticos, nada", () => {
    expect(systemDiagnoses(base)).toEqual([]);
  });
  it("orden de las pestañas, por día y sin repetidos (código o texto igual)", () => {
    const rec: ClinicalRecord = {
      ...base,
      timelines: {
        ...base.timelines,
        dxNeuro: [
          dx("dxNeuro", "2026-11-05", "Convulsiones neonatales", 1),
          dx("dxNeuro", "2026-11-02", "Encefalopatía hipóxico-isquémica del recién nacido", 2),
          dx("dxNeuro", "2026-11-06", "convulsiones  NEONATALES", 3),
          dx("dxNeuro", "2026-11-07", "P91.6", 4),
        ],
        dxResp: [dx("dxResp", "2026-11-02", "Persistencia de la circulación fetal / hipertensión pulmonar")],
      },
    };
    const g = systemDiagnoses(rec);
    expect(g.map((x) => x.system)).toEqual(["Respiratorio", "Neurológico"]);
    expect(g[1]!.items.map((r) => r.id)).toEqual(["dxNeuro-2", "dxNeuro-1"]);
  });
  it("omite los que ya figuran por código en los diagnósticos de egreso", () => {
    const rec: ClinicalRecord = {
      ...base,
      timelines: {
        ...base.timelines,
        dxInfec: [dx("dxInfec", "2026-11-02", "Sífilis congénita, sin otra especificación")],
      },
    };
    expect(systemDiagnoses(rec, ["A50.9"])).toEqual([]);
  });
});

describe("epicrisis: punto 11", () => {
  const rec: ClinicalRecord = {
    ...base,
    diagnoses: ["P91.6"],
    timelines: {
      ...base.timelines,
      dxNeuro: [
        dx("dxNeuro", "2026-11-02", "Encefalopatía hipóxico-isquémica del recién nacido", 1),
        dx("dxNeuro", "2026-11-04", "Convulsiones neonatales", 2),
      ],
    },
  };
  const text = generateEpicrisisDraft(rec, "2026-11-20");
  it("suma los de las pestañas sin repetir los del ingreso, sin observaciones", () => {
    expect(text).toContain("Diagnósticos durante la internación, por sistema:");
    expect(text).toContain("- Neurológico: Convulsiones neonatales (texto libre).");
    expect(text).not.toMatch(/Neurológico: Encefalopatía/);
    expect(text).not.toContain("Observación ficticia");
  });
  it("un borrador viejo sin la clave no queda desfasado si no hay diagnósticos por sistema", () => {
    const now = epicrisisSnapshot(base, "2026-11-20");
    const old = Object.fromEntries(Object.entries(now).filter(([k]) => k !== "sysDiagnoses"));
    expect(computeDraftDiff(old, now)).toEqual([]);
    // Un borrador que ya tenía la clave sí avisa de un diagnóstico nuevo.
    const withDx = epicrisisSnapshot(rec, "2026-11-20");
    expect(computeDraftDiff(now, withDx).map((d) => d.label)).toContain("Diagnósticos por sistema");
    // Uno sin la clave no (como la maqueta desde el corte 3: un cambio de formato no es un cambio).
    expect(computeDraftDiff(old, withDx).map((d) => d.label)).not.toContain("Diagnósticos por sistema");
  });
});
