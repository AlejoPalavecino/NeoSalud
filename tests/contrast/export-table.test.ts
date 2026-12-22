import { describe, expect, it } from "vitest";
import { buildExportTable, deriveAntibioticDays, deriveLevelDays } from "@/clinical-engine/export-table";
import { ALL_FIELDS } from "@/clinical-schema";
import { prepareLikeApp } from "./maqueta";
import { assertStillPending, exportWithoutPending } from "./pending-maqueta";
import { maqueta, preparedPatients, toRecord } from "./records";

// Contraste con la maqueta (maqueta/engine.js buildExportTable) en los 30 pacientes ficticios, más los
// chequeos de maqueta/tests/verificar-exportacion.js. Diferencias deliberadas del producto, excluidas:
//  - fenton_clasificacion: Fenton 2025 está bloqueado hasta tener las tablas oficiales.
//  - codigo_anon: el seudónimo del producto lo pasa quien llama (HMAC), la maqueta numera por posición.
//  - aislamiento_desde en la pseudonimizada: la maqueta deja la fecha exacta; el producto la pasa a mm/aaaa
//    (la exportación pseudonimizada no lleva fechas exactas, docs/11 PED-05).

/* eslint-disable @typescript-eslint/no-explicit-any */
const REF_DATE = "2026-11-22";
const ENG = maqueta.engine;
const patients = preparedPatients().map((p) => prepareLikeApp(maqueta, p));
const records = patients.map(toRecord);

const EXCLUDED_ALWAYS = ["fenton_clasificacion"];
const EXCLUDED_ANON = ["codigo_anon", "aislamiento_desde"];

function columns(table: { headers: [string, string][]; rows: unknown[][] }, skip: string[]) {
  const keep = table.headers.map((h, i) => [h[0], i] as const).filter(([k]) => !skip.includes(k));
  return {
    headers: table.headers.filter((h) => !skip.includes(h[0])),
    rows: table.rows.map((r) => keep.map(([, i]) => r[i])),
  };
}

describe("contraste con la maqueta: exportación con todas las variables", () => {
  it.each([
    ["identificada", false, EXCLUDED_ALWAYS],
    ["pseudonimizada", true, [...EXCLUDED_ALWAYS, ...EXCLUDED_ANON]],
  ] as const)("%s: mismas cabeceras y celdas en los 30 pacientes", (_name, anon, skip) => {
    assertStillPending();
    const m = exportWithoutPending(ENG.buildExportTable(patients, { anon }));
    const t = buildExportTable(records, { anon, asOf: REF_DATE });
    expect(t.headers).toEqual(m.headers);
    expect(t.derived).toEqual(m.derived);
    expect(t.rows).toHaveLength(30);
    const a = columns(t, [...skip]);
    const b = columns(m, [...skip]);
    expect(a.headers).toEqual(b.headers);
    a.rows.forEach((row, i) => {
      row.forEach((cell, j) => {
        expect(cell, `${patients[i]!.id} · ${a.headers[j]![0]}`).toStrictEqual(b.rows[i]![j]);
      });
    });
  });

  it("una columna por variable del esquema más las derivadas", () => {
    const t = buildExportTable(records, { asOf: REF_DATE });
    expect(t.headers).toHaveLength(2 + ALL_FIELDS.length + t.derived.length);
    expect(t.rows.every((r) => r.length === t.headers.length)).toBe(true);
    const keys = t.headers.map((h) => h[0]);
    for (const k of ["dias_uci", "dias_uti1", "dias_uti2", "dias_ce", "dias_vm", "dias_cpap", "dias_o2"])
      expect(keys).toContain(k);
    for (const k of ["dias_cvu", "dias_cau", "dias_picc", "dias_cvc", "dias_antibioticos", "dbp_jensen"])
      expect(keys).toContain(k);
  });

  it("la pseudonimizada no trae identificatorios, usa el seudónimo que se le pasa y fechas a mes/año", () => {
    const t = buildExportTable(records, { anon: true, asOf: REF_DATE, pseudonym: (r) => `PSN-${r.code}` });
    const keys = t.headers.map((h) => h[0]);
    for (const k of [
      "id",
      "nombre",
      "hc",
      "rnDni",
      "motherName",
      "motherDni",
      "fatherName",
      "birthTime",
      "idBand",
    ])
      expect(keys).not.toContain(k);
    expect(t.rows[0]![0]).toBe(`PSN-${records[0]!.code}`);
    const bd = keys.indexOf("birthDate");
    expect(t.rows.every((r) => r[bd] === "" || /^\d{2}\/\d{4}$/.test(String(r[bd])))).toBe(true);
    const sd = keys.indexOf("aislamiento_desde");
    expect(t.rows.every((r) => r[sd] === "" || r[sd] === "NA" || /^\d{2}\/\d{4}$/.test(String(r[sd])))).toBe(
      true,
    );
    const full = buildExportTable(records, { asOf: REF_DATE });
    const fb = full.headers.findIndex((h) => h[0] === "birthDate");
    expect(full.rows.every((r) => r[fb] === "" || /^\d{2}\/\d{2}\/\d{4}$/.test(String(r[fb])))).toBe(true);
  });

  it("los días por nivel suman la estadía (recorrido armado a mano y toda la cohorte)", () => {
    const demo = toRecord({
      ...JSON.parse(JSON.stringify(patients[0])),
      admitDate: "2026-08-01",
      dischargeDate: "2026-09-10",
      status: "egresado",
      levelHistory: [
        { date: "2026-08-01", level: "UCI" },
        { date: "2026-08-15", level: "UTI1", from: "UCI" },
        { date: "2026-08-25", level: "UCI", from: "UTI1" },
        { date: "2026-08-30", level: "CE", from: "UCI" },
      ],
    });
    const ld = deriveLevelDays(demo, REF_DATE);
    expect(ld.days).toEqual({ UCI: 19, UTI1: 10, UTI2: 0, CE: 11 });
    expect([ld.changes, ld.escalations]).toEqual([3, 1]);
    const t = buildExportTable([demo], { asOf: REF_DATE });
    const col = (k: string) => t.headers.findIndex((h) => h[0] === k);
    const sum = ["dias_uci", "dias_uti1", "dias_uti2", "dias_ce"].reduce(
      (a, k) => a + Number(t.rows[0]![col(k)]),
      0,
    );
    expect(sum).toBe(Number(t.rows[0]![col("estadia_dias")]));
    for (const rec of records) {
      const d = deriveLevelDays(rec, REF_DATE);
      if (!d.known) continue;
      expect(
        Object.values(d.days).reduce((a, b) => a + b, 0),
        rec.code,
      ).toBe(buildExportTable([rec], { asOf: REF_DATE }).rows[0]![col("estadia_dias")]);
    }
  });

  it("antibióticos: suma de episodios; sin episodios y sin cierre queda vacío, nunca 0", () => {
    const withIaas = (eps: any[], cov: string | null) => {
      const r = toRecord(patients[0]!);
      return {
        ...r,
        timelines: { ...r.timelines, iaas: eps },
        coverage: { ...r.coverage, iaas: cov },
      };
    };
    const ep = (abx1: string, days: number | null) => ({ id: abx1, abx1, days });
    expect(deriveAntibioticDays(withIaas([ep("Vancomicina", 10), ep("Meropenem", 7)], "completa"))).toBe(17);
    expect(deriveAntibioticDays(withIaas([], "incompleta"))).toBe("");
    expect(deriveAntibioticDays(withIaas([], "completa"))).toBe(0);
    expect(deriveAntibioticDays(withIaas([ep("Vancomicina", null)], "completa"))).toBe("");
  });

  it("un paciente en blanco no exporta 0 ni «No» inventados", () => {
    const base = toRecord(patients.find((p: any) => p.status === "ingreso_incompleto") ?? patients[0]!);
    const blank = {
      ...base,
      values: {},
      levelHistory: [],
      diagnoses: [],
      dischargeDiagnoses: [],
      isolation: undefined,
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
    const t = buildExportTable([blank], { asOf: REF_DATE });
    const bad = t.headers
      .map((h, i) => [h[0], t.rows[0]![i]] as const)
      .filter(([k, v]) => (v === 0 || v === "No") && k !== "estadia_dias");
    expect(bad).toEqual([]);
  });
});
/* eslint-enable @typescript-eslint/no-explicit-any */
