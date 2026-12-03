import { describe, expect, it } from "vitest";
import { analyzeRows, normalizeRow, parseDateCell, parseNumberCell, type ExistingAdmission } from "./analyze";
import type { SheetRow } from "./workbook";

// Casos ficticios.
const TODAY = "2026-12-02";
const SECTORS = [
  { id: "UCI", name: "UCI" },
  { id: "UTI2", name: "UTI 2" },
];
const row = (n: number, cells: SheetRow["cells"]): SheetRow => ({ rowNumber: n, cells });
const existing = (over: Partial<ExistingAdmission> = {}): ExistingAdmission => ({
  patientId: "p1",
  admissionId: "a1",
  code: "NEO-2026-000004",
  fullName: "RN Ficticio Uno",
  sectorId: "UTI2",
  sectorName: "UTI 2",
  active: true,
  values: { hc: "HC-1", sex: "M", birthDate: "2026-11-22", tempC: 36.5 },
  ...over,
});

describe("celdas", () => {
  it("fechas: celda de fecha, dd/mm/aaaa y ISO; inválidas son undefined", () => {
    expect(parseDateCell(new Date(Date.UTC(2026, 10, 20)))).toBe("2026-11-20");
    expect(parseDateCell("20/11/2026")).toBe("2026-11-20");
    expect(parseDateCell("2026-11-20")).toBe("2026-11-20");
    expect(parseDateCell("31/02/2026")).toBeUndefined();
    expect(parseDateCell("ayer")).toBeUndefined();
    expect(parseDateCell(null)).toBeNull();
  });
  it("números con coma decimal; sin separador de miles", () => {
    expect(parseNumberCell("36,7")).toBe(36.7);
    expect(parseNumberCell(2640)).toBe(2640);
    expect(parseNumberCell("2.640,5")).toBeUndefined();
    expect(parseNumberCell(null)).toBeNull();
  });
});

describe("normalizeRow", () => {
  it("lo vacío queda vacío: no completa EG ni peso (diferencia con la maqueta)", () => {
    const n = normalizeRow(
      { hc: "HC-9", nombre: "RN Ficticio", sexo: "Femenino", fecha_nacimiento: "01/12/2026" },
      TODAY,
    );
    expect(n.errors).toEqual([]);
    expect(n.values).toEqual({ hc: "HC-9", sex: "F", birthDate: "2026-12-01" });
  });
  it("valida rangos del esquema, enteros, fechas futuras y orden de fechas", () => {
    const n = normalizeRow(
      {
        hc: "HC-9",
        sexo: "X",
        fecha_nacimiento: "03/12/2026",
        eg_sem: 50,
        eg_dias: "2,5",
        peso_g: "mucho",
      },
      TODAY,
    );
    expect(n.errors).toEqual([
      "Sexo: «X» no es F, M ni I",
      "Fecha de nacimiento: 03/12/2026 es posterior a hoy",
      "EG semanas: máximo 43",
      "EG días: tiene que ser un número entero",
      "Peso al nacer (g): «mucho» no es un número",
    ]);
    expect(
      normalizeRow({ fecha_nacimiento: "20/11/2026", fecha_ingreso: "19/11/2026" }, TODAY).errors,
    ).toEqual(["La fecha de ingreso es anterior a la de nacimiento"]);
  });
});

describe("analyzeRows", () => {
  const base = { sexo: "M", fecha_nacimiento: "22/11/2026" };
  it("alta nueva, actualización verificada, bloqueo 3-ID, error y sin cambios", () => {
    const map = new Map([
      ["HC-1", [existing()]],
      [
        "HC-2",
        [
          existing({
            admissionId: "a2",
            code: "NEO-2026-000005",
            values: { hc: "HC-2", sex: "F", birthDate: "2026-11-22" },
          }),
        ],
      ],
      [
        "HC-3",
        [
          existing({
            admissionId: "a3",
            values: { hc: "HC-3", sex: "M", birthDate: "2026-11-22", tempC: 36.5 },
          }),
        ],
      ],
      ["HC-5", [existing({ admissionId: "a5", values: { hc: "HC-5", sex: "M" } })]],
    ]);
    const out = analyzeRows(
      [
        row(2, {
          hc: "HC-NUEVA",
          nombre: "RN Ficticio Dos",
          sexo: "F",
          fecha_nacimiento: "21/11/2026",
          eg_sem: 36,
          eg_dias: 4,
          peso_g: 2640,
          nivel_cuidados: "intermedios", // sector viejo: se lee como UTI 2
        }),
        row(3, {
          hc: "HC-1",
          ...base,
          temp_ingreso: "36,7",
          edad_materna: 30,
          nombre: "Otro Nombre",
          nivel_cuidados: "UCIN",
        }),
        row(4, { hc: "HC-2", ...base }),
        row(5, { hc: "HC-3", ...base, temp_ingreso: 36.5 }),
        row(6, { hc: "HC-5", ...base }),
        row(7, { nombre: "Sin HC", ...base }),
      ],
      map,
      SECTORS,
      TODAY,
    );
    expect(out.map((r) => r.kind)).toEqual(["create", "update", "blocked", "unchanged", "blocked", "error"]);
    expect(out[0]!.data.sectorId).toBe("UTI2");
    expect(out[0]!.data.values).not.toHaveProperty("tempC");
    expect(out[1]!.changes).toEqual([
      { key: "tempC", label: "Temperatura al ingreso (°C)", current: 36.5, proposed: 36.7 },
      { key: "maternalAge", label: "Edad materna (años)", current: null, proposed: 30 },
    ]);
    expect(out[1]!.issues.map((i) => i.text)).toEqual([
      "Reemplaza datos ya cargados: Temperatura al ingreso (°C)",
      "El nombre en la planilla («Otro Nombre») no coincide con la ficha; no se modifica",
      "El nivel de cuidados no se cambia por importación (ficha: UTI 2); usá «Cambiar nivel de cuidados»",
    ]);
    expect(out[2]!.data.idCheck).toEqual({ hc: true, sex: false, birthDate: true });
    expect(out[2]!.issues[0]!.text).toMatch(/^Bloqueo 3-ID: no coincide sexo \(ficha: F; planilla: M\)/);
    // Fecha de nacimiento vacía en la ficha: no verifica.
    expect(out[4]!.data.idCheck).toEqual({ hc: true, sex: true, birthDate: false });
    expect(out[5]!.issues.map((i) => i.text)).toEqual(["Falta la HC"]);
  });

  it("HC repetida en la planilla o en dos pacientes; nivel o nombre faltantes en un alta", () => {
    const map = new Map([["HC-D", [existing(), existing({ patientId: "p2" })]]]);
    const out = analyzeRows(
      [
        row(2, { hc: "HC-R", nombre: "A", ...base }),
        row(3, { hc: "HC-R", nombre: "B", ...base }),
        row(4, { hc: "HC-D", ...base }),
        row(5, { hc: "HC-N", ...base, nivel_cuidados: "Aislamiento" }),
      ],
      map,
      SECTORS,
      TODAY,
    );
    expect(out.map((r) => r.kind)).toEqual(["error", "error", "blocked", "error"]);
    expect(out[0]!.issues[0]!.text).toBe("La HC HC-R está repetida en la planilla");
    expect(out[3]!.issues.map((i) => i.text)).toEqual([
      "Falta el nombre para el ingreso nuevo",
      "Nivel de cuidados «Aislamiento» inexistente o inactivo",
    ]);
  });
});
