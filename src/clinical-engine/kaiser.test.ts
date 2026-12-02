import { describe, expect, it } from "vitest";
import casos from "./__fixtures__/kaiser-casos.json";
import { calcKaiser } from "./kaiser";

type Caso = {
  version: "2017" | "2024";
  incidencia: number;
  egSemanas: number;
  egDias: number;
  tempMaxC: number;
  horasRpm: number;
  egb: string;
  atb: string;
  oficial: { alNacer: number; buenAspecto: number; equivoco: number; enfermedadClinica: number };
};

const base = {
  version: "2024" as const,
  incidence: 0.5,
  gaWeeks: 39,
  gaDays: 0,
  maxTempC: 37.5,
  romHours: 10,
  gbs: "Negativo",
  maternalAbx: "Sin ATB o < 2 h",
};

describe(`Kaiser contra la calculadora oficial (${casos.fuente})`, () => {
  it.each((casos.casos as Caso[]).map((c, i) => [i + 1, c] as const))("caso %i", (_i, c) => {
    const r = calcKaiser({
      version: c.version,
      incidence: c.incidencia,
      gaWeeks: c.egSemanas,
      gaDays: c.egDias,
      maxTempC: c.tempMaxC,
      romHours: c.horasRpm,
      gbs: c.egb,
      maternalAbx: c.atb,
    });
    if (!r.applicable || !r.ready) throw new Error("debería calcular");
    const got = {
      alNacer: r.riskBirth,
      buenAspecto: r.byExam["Buen aspecto"].posterior,
      equivoco: r.byExam["Equívoco"].posterior,
      enfermedadClinica: r.byExam["Enfermedad clínica"].posterior,
    };
    for (const k of Object.keys(c.oficial) as (keyof Caso["oficial"])[]) {
      // La oficial redondea a 2 decimales; tolerancia relativa para riesgos altos.
      const tol = Math.max(0.05, c.oficial[k] * 0.005);
      expect(
        Math.abs(got[k] - c.oficial[k]),
        `${k}: oficial ${c.oficial[k]}, calculado ${got[k]}`,
      ).toBeLessThanOrEqual(tol);
    }
  });
});

describe("Kaiser no inventa datos", () => {
  it("no aplica bajo 35 semanas ni sin EG", () => {
    expect(calcKaiser({ ...base, gaWeeks: 34 })).toEqual({ applicable: false });
    expect(calcKaiser({ ...base, gaWeeks: "" })).toEqual({ applicable: false });
  });
  it("lista lo que falta, incluidos los días de EG", () => {
    const r = calcKaiser({ ...base, gaDays: "", maxTempC: null, gbs: "", maternalAbx: "otro" });
    expect(r).toEqual({
      applicable: true,
      ready: false,
      missing: [
        "días de edad gestacional",
        "temperatura materna máxima",
        "estado de estreptococo grupo B",
        "antibióticos intraparto (categoría Kaiser)",
      ],
    });
  });
  it("sin incidencia local no calcula", () => {
    expect(calcKaiser({ ...base, incidence: null })).toMatchObject({ ready: false });
  });
  it("0 horas de bolsa rota es un dato válido (cesárea con bolsa íntegra)", () => {
    expect(calcKaiser({ ...base, romHours: 0 })).toMatchObject({ ready: true });
  });
  it("usa la incidencia oficial más cercana", () => {
    expect(calcKaiser({ ...base, incidence: 0.33 })).toMatchObject({ incidence: 0.3 });
  });
  it("sin examen elegido no hay riesgo posterior", () => {
    expect(calcKaiser(base)).toMatchObject({ examStatus: null, posterior: null });
    expect(calcKaiser({ ...base, examStatus: "Equívoco" })).toMatchObject({ examStatus: "Equívoco" });
  });
});
