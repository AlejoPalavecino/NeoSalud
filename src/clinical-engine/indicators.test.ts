import { describe, expect, it } from "vitest";
import { TIMELINE_IDS } from "@/clinical-schema/timelines";
import {
  buildModel,
  changeOf,
  computeIndicators,
  isMicro,
  periodOf,
  previousOf,
  status28,
  type BirthRecord,
} from "./indicators";
import type { ClinicalRecord } from "./record";

// Casos chicos calculados a mano con el diccionario del 29/12/2026. La cohorte completa se compara con la
// maqueta en tests/contrast/indicators.test.ts. Datos ficticios.

function record(over: Partial<Omit<ClinicalRecord, "timelines">> & { timelines?: object }): ClinicalRecord {
  return {
    code: "NEO-2026-000001",
    fullName: "RN Ficticio",
    sector: null,
    status: "hospitalizado",
    dischargeDate: null,
    values: {},
    diagnoses: [],
    dischargeDiagnoses: [],
    dxSnomed: {},
    dxCustom: {},
    indicationProfile: null,
    neocosurMort: null,
    neocosurHic: null,
    coverage: { resp: null, nutr: null, iaas: null },
    ...over,
    timelines: {
      ...(Object.fromEntries(TIMELINE_IDS.map((id) => [id, []])) as unknown as ClinicalRecord["timelines"]),
      ...over.timelines,
    },
  };
}
const birth = (over: Partial<BirthRecord>): BirthRecord => ({
  id: over.id ?? crypto.randomUUID(),
  date: "2026-11-05",
  destination: "Internación conjunta",
  values: {},
  admissionCode: null,
  status28: null,
  deathDate: null,
  ...over,
});
const TODAY = "2026-11-30";
const november = (records: ClinicalRecord[], births: BirthRecord[] = [], beds = 2, today = TODAY) => {
  const model = buildModel({ records, births, beds: [{ from: null, beds }], today });
  return computeIndicators(model, periodOf(model, "month", "2026-11"));
};

describe("días-paciente, ocupación y estancia", () => {
  it("el día de egreso no cuenta, y quien entra y sale el mismo día cuenta uno", () => {
    const c = november([
      // 1 al 11: 10 días-paciente y 10 de estancia.
      record({
        code: "A",
        status: "egresado",
        dischargeDate: "2026-11-11",
        values: { admitDate: "2026-11-01", hc: "1", condition: "Alta a domicilio" },
      }),
      // Entra y sale el mismo día: 1 día-paciente y 1 de estancia.
      record({
        code: "B",
        status: "egresado",
        dischargeDate: "2026-11-20",
        values: { admitDate: "2026-11-20", hc: "2", condition: "Derivado a otra institución" },
      }),
      // Sigue internado desde el 21: 10 días-paciente hasta el 30.
      record({ code: "C", values: { admitDate: "2026-11-21", hc: "3" } }),
    ]);
    expect(c.O01.value).toBe(21);
    expect(c.O05).toMatchObject({ n: 21, d: 60, value: 35 });
    expect(c.A10).toMatchObject({ value: 5.5, median: 5.5, d: 2 });
    expect(c.O10.value).toBe(1); // 2 egresos en 2 camas.
    expect(c.A04).toMatchObject({ value: 50, reasons: [{ label: "Sin responder", n: 1 }] });
  });

  it("denominador cero: sin valor y con el motivo, nunca 0 %", () => {
    const c = november([record({ values: { admitDate: "2026-11-21", hc: "3" } })], [], 0);
    expect(c.O05).toMatchObject({ value: null, why: "Faltan las camas operativas" });
    expect(c.M01.value).toBeNull();
    expect(c.A10.value).toBeNull();
  });
});

describe("nacidos vivos y cesáreas", () => {
  it("mellizos por cesárea: dos nacidos vivos y un solo evento", () => {
    const twin = { motherDni: "30.111.222", deliveryType: "Cesárea de urgencia" };
    const c = november(
      [],
      [
        birth({ values: twin }),
        birth({ values: twin }),
        birth({ values: { motherDni: "28.000.111", deliveryType: "Vaginal espontáneo" } }),
        birth({ values: { motherDni: "27.000.111" } }),
      ],
    );
    expect(c.R01).toMatchObject({ value: 4, events: 3 });
    expect(c.R04).toMatchObject({ n: 1, d: 2, value: 50, missing: 1 });
  });
});

describe("mortalidad neonatal institucional", () => {
  const today = "2026-12-31";
  it("cuenta a los que fallecieron antes de los 28 días, dentro o fuera de Neo", () => {
    const dead = record({
      code: "D",
      status: "fallecido",
      dischargeDate: "2026-11-15",
      values: { admitDate: "2026-11-05", birthDate: "2026-11-05", hc: "9", condition: "Fallecido" },
    });
    const c = november(
      [dead],
      [
        birth({ destination: "Neonatología", admissionCode: "D" }), // 10 días: tardía.
        birth({ destination: "Fallecido en sala de partos" }), // 0 días: precoz.
        birth({ status28: "Fallecido", deathDate: "2026-12-10" }), // 35 días: no es neonatal.
        birth({ status28: "Vivo" }),
        birth({}), // Sin responder: el número queda provisional.
      ],
      2,
      today,
    );
    expect(c.M03).toMatchObject({ n: 2, d: 5, value: 400, provisional: true });
    expect([c.M04.n, c.M05.n]).toEqual([1, 1]);
    expect(c.M13).toMatchObject({ value: 80, unknown: 1, pending: 0 });
  });

  it("antes de los 28 días el estado está pendiente, no vivo", () => {
    expect(status28(birth({}), null, "2026-12-02")).toEqual({
      state: "pending",
      due: "2026-12-03",
      derived: false,
    });
    expect(status28(birth({}), null, "2026-12-03").state).toBe("unknown");
  });
});

describe("reingreso no programado a 72 h", () => {
  const stay = (code: string, admitDate: string, out: string | null, values = {}) =>
    record({
      code,
      status: out ? "egresado" : "hospitalizado",
      dischargeDate: out,
      values: {
        hc: "55",
        birthDate: "2026-11-01",
        admitDate,
        ...(out && { condition: "Alta a domicilio" }),
        ...values,
      },
    });
  const back = (admitDate: string, values: object) =>
    november([stay("A", "2026-11-01", "2026-11-10"), stay("B", admitDate, null, values)]).A07;

  it("hasta 3 días, no programado y por el mismo problema", () => {
    const same = { readmitPlanned: "No", readmitSame: "Sí" };
    expect(back("2026-11-13", same)).toMatchObject({ n: 1, d: 1, value: 100, missing: 0 });
    expect(back("2026-11-14", same)).toMatchObject({ n: 0, value: 0 });
    expect(back("2026-11-12", { ...same, readmitPlanned: "Sí" })).toMatchObject({ n: 0, missing: 0 });
    // Sin las respuestas no se cuenta como reingreso: se informa que falta.
    expect(back("2026-11-12", {})).toMatchObject({ n: 0, missing: 1 });
  });
});

describe("microprematuro (corrección del médico, 30/12/2026)", () => {
  it("menos de 26 semanas o menos de 750 g; sin datos suficientes, sin responder", () => {
    expect(isMicro(25 * 7 + 6, 900)).toBe(true);
    expect(isMicro(26 * 7, 749)).toBe(true);
    expect(isMicro(26 * 7, 750)).toBe(false);
    expect(isMicro(25 * 7, null)).toBe(true);
    expect(isMicro(26 * 7, null)).toBeNull();
    expect(isMicro(null, null)).toBeNull();
  });
});

describe("períodos y cambios", () => {
  const model = buildModel({
    records: [record({ values: { admitDate: "2026-10-03", hc: "1" } })],
    births: [],
    beds: [{ from: null, beds: 2 }],
    today: "2026-11-22",
  });
  it("un mes en curso se compara con los mismos días del anterior", () => {
    const per = periodOf(model, "month", "2026-11");
    const prev = previousOf(model, per)!;
    expect([per.to - per.from, prev.to - prev.from]).toEqual([21, 21]);
    expect(previousOf(model, periodOf(model, "month", "2026-10"))).toBeNull();
    expect(periodOf(model, "r12", "2026-11")).toMatchObject({ clipped: true });
  });
  it("los porcentajes cambian en puntos y desde cero no se calcula", () => {
    const x = (value: number | null, unit: "pct" | "n") => ({ value, unit, n: null, d: null, why: "" });
    expect(changeOf(x(60, "pct"), x(50, "pct"))).toEqual({ kind: "pp", value: 10 });
    expect(changeOf(x(60, "n"), x(50, "n"))).toEqual({ kind: "pct", value: 20 });
    expect(changeOf(x(3, "n"), x(0, "n"))).toEqual({ kind: "nc" });
    expect(changeOf(x(null, "pct"), x(50, "pct"))).toBeNull();
  });
});
