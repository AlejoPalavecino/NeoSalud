import { describe, expect, it } from "vitest";
import { deriveCatheters, deriveRespiratory, deriveRopWorst, type StayInput } from "./hospitalization";

// Prematuro de 28+0 nacido el 01/01: 36 semanas de EGC = día 56.
const s: StayInput = {
  gaWeeks: 28,
  gaDays: 0,
  birthWeight: 1000,
  birthDate: "2026-01-01",
  admitDate: "2026-01-01",
  dischargeDate: "2026-03-31",
  deceased: false,
  asOf: "2026-12-01",
};

describe("DBP desde la cronología respiratoria", () => {
  const resp = (ev36: Record<string, unknown>) =>
    deriveRespiratory(
      [
        { day: 0, modality: "CPAP", fio2: 40, flow: null },
        { day: 20, modality: "CN", fio2: 30, flow: 1 },
        { day: 50, ...ev36 } as never,
      ],
      "completa",
      s,
    );

  it("con cronología incompleta no clasifica", () => {
    expect(
      deriveRespiratory([{ day: 0, modality: "CPAP", fio2: 40, flow: null }], "incompleta", s).jensen,
    ).toBe("Pendiente de cierre de cronología");
  });
  it("ventilación invasiva a las 36 semanas: Jensen 3 y severa", () => {
    expect(resp({ modality: "VMC", fio2: 35 })).toMatchObject({
      jensen: expect.stringMatching(/^Grado 3/),
      bancalari: "Severa",
    });
  });
  it("cánula sin flujo registrado no se clasifica como grado 1 (no se inventa el dato)", () => {
    expect(resp({ modality: "CN", fio2: 25, flow: null }).jensen).toBe(
      "No evaluable: falta el flujo de la cánula a las 36 sem",
    );
  });
  it("soporte no invasivo sin FiO₂ registrada: Bancalari no evaluable", () => {
    expect(resp({ modality: "CPAP", fio2: null })).toMatchObject({
      jensen: expect.stringMatching(/^Grado 2/),
      bancalari: "No evaluable: falta la FiO₂ a las 36 sem",
    });
  });
  it("sin soporte a los 28 días ni a las 36 semanas: sin DBP", () => {
    const r = deriveRespiratory([{ day: 0, modality: "AA", fio2: 21, flow: null }], "completa", s);
    expect(r).toMatchObject({ hasDbp: false, jensen: "Sin DBP", bancalari: "Sin DBP" });
  });
  it("sin EG no evalúa", () => {
    expect(deriveRespiratory([], "completa", { ...s, gaWeeks: "" }).jensen).toBe(
      "No evaluable: falta la edad gestacional",
    );
  });
});

describe("catéteres y ROP", () => {
  it("un catéter sin retiro cuenta hasta el egreso", () => {
    expect(deriveCatheters([{ type: "PICC", insertDay: 10, removeDay: "" }], s).totalDays).toBe(79);
  });
  it("ROP: fuera de riesgo, sin controles (deuda) y peor estadio", () => {
    expect(deriveRopWorst([], 36, 2800).summary).toBe("Fuera de riesgo (No aplica)");
    expect(deriveRopWorst([], 28, 1000).summary).toBe("Sin controles registrados (deuda de registro)");
    expect(
      deriveRopWorst(
        [
          { stage: "1", zone: "II", plus: "No", treatment: null },
          { stage: "3", zone: "II", plus: "Sí", treatment: "Fotocoagulación láser" },
        ],
        26,
        800,
      ).summary,
    ).toBe("Estadio 3 · Zona II · Plus: Sí · Tratada");
  });
});
