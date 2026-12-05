import ExcelJS from "exceljs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dataDictionary } from "@/clinical-schema";
import {
  exportDataset,
  masterCells,
  masterHeader,
  pseudoCells,
  pseudoHeader,
} from "@/server/exports/dataset";
import { dictionaryRows } from "@/server/exports/dictionary";
import { masterWorkbook, SHEETS } from "@/server/exports/excel";
import { pseudonym } from "@/server/exports/pseudonym";
import { seedCohort } from "../../prisma/seed-cohort";
import { maqueta, preparedPatients } from "../contrast/records";
import { hasDb, resetDb, testPrisma } from "./db";

// Exportaciones desde la cohorte ficticia cargada en la base: el Excel Maestro se arma y se vuelve a
// abrir con sus 7 hojas; el CSV pseudonimizado no lleva datos filiatorios.

describe.skipIf(!hasDb)("exportaciones", () => {
  const db = testPrisma();
  beforeAll(async () => {
    await resetDb(db);
    await db.$executeRawUnsafe('ALTER TABLE "clinical_documents" DISABLE TRIGGER clinical_documents_firmado');
    await db.$executeRawUnsafe('DELETE FROM "clinical_documents"');
    await db.$executeRawUnsafe('ALTER TABLE "clinical_documents" ENABLE TRIGGER clinical_documents_firmado');
    await seedCohort(db);
  });
  afterAll(() => db.$disconnect());

  it("el Excel Maestro trae las 7 hojas con la base y las tasas de la maqueta", async () => {
    const d = await exportDataset(db, "2026-11-22");
    expect(d.stats).toEqual(maqueta.engine.computeStatistics(preparedPatients(), {}));
    const wb = new ExcelJS.Workbook();
    // Los tipos de ExcelJS esperan el Buffer de Node anterior; el contenido es el mismo.
    const file = await masterWorkbook(d, "Dra. Prueba (Neonatología de planta)");
    await wb.xlsx.load(file as unknown as ExcelJS.Buffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(SHEETS.map(([, title]) => title));
    const base = wb.getWorksheet("2. Base maestra")!;
    expect(base.rowCount).toBe(31);
    expect((base.getRow(1).values as unknown[]).slice(1)).toEqual(masterHeader(d));
    // Una columna por variable del esquema más las derivadas, con los mismos valores que el motor.
    expect(masterHeader(d)).toHaveLength(2 + dataDictionary().length + d.table.derived.length);
    expect(masterCells(d)).toHaveLength(30);
    const codes = base.getColumn(1).values.slice(2);
    expect(codes).toContain("NEO-2026-000001");
    const rates = wb.getWorksheet("6. Tasas de morbilidad")!;
    expect(rates.getRow(2).getCell(2).value).toBe(d.stats.dbp.yes);
    expect(rates.getRow(2).getCell(3).value).toBe(d.stats.dbp.denom);
    expect(wb.getWorksheet("7. Errores y deuda de registro")!.rowCount).toBe(d.debt.length + 1);
    expect(d.debt.length).toBeGreaterThan(0);
  });

  it("el CSV pseudonimizado no lleva nombre, HC ni DNI y el seudónimo es estable", async () => {
    const d = await exportDataset(db, "2026-11-22");
    const rows = pseudoCells(d);
    const header = pseudoHeader(d);
    expect(header[0]).toBe("codigo_anon");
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
      expect(header).not.toContain(k);
    expect(header).toContain("dias_antibioticos");
    expect(rows.every((r) => r.length === header.length)).toBe(true);
    const text = JSON.stringify(rows);
    for (const r of d.master) {
      expect(text).not.toContain(r.fullName);
      expect(text).not.toContain(r.code);
      if (r.hc) expect(text).not.toContain(r.hc);
    }
    expect(new Set(rows.map((r) => r[0])).size).toBe(30);
    expect(rows.every((r) => /^PSN-[0-9A-F]{12}$/.test(String(r[0])))).toBe(true);
    expect(pseudonym("NEO-2026-000001")).toBe(pseudonym("NEO-2026-000001"));
    expect(pseudonym("NEO-2026-000001")).toMatch(/^PSN-[0-9A-F]{12}$/);
  });

  it("el diccionario lleva todas las variables del esquema y las derivadas", () => {
    const rows = dictionaryRows();
    expect(rows.filter((r) => r.status !== "Derivada")).toHaveLength(dataDictionary().length);
    expect(rows.some((r) => r.status === "Derivada")).toBe(true);
  });
});
