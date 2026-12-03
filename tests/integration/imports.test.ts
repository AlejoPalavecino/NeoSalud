import ExcelJS from "exceljs";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { Role } from "@/generated/prisma/enums";
import { FIELD_BY_KEY } from "@/clinical-schema";
import { createQuickAdmission, saveSection, type Actor } from "@/server/clinical/census";
import { loadAdmission } from "@/server/clinical/record";
import { commitBatch, createBatch, decideRow, discardBatch, loadBatch } from "@/server/imports/batch";
import { IMPORT_COLUMNS } from "@/server/imports/columns";
import { importTemplate, ImportFileError, readImportFile } from "@/server/imports/workbook";
import { hashPassword } from "@/server/security/password";
import { hasDb, resetDb, testPrisma } from "./db";

// Importación de planillas (maqueta viewImportar) con casos ficticios.

const TEMP_SECTION = FIELD_BY_KEY.get("tempC")!.sectionId;
const client = { ip: "10.0.0.3", userAgent: "vitest" };
const TODAY = "2026-12-02";

async function xlsx(
  rows: (string | number | Date | null)[][],
  headers = IMPORT_COLUMNS.map((c) => c.header),
) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Pacientes");
  ws.addRow(headers);
  for (const r of rows) ws.addRow(r);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe("plantilla y lectura del .xlsx", () => {
  it("la plantilla trae la hoja de datos vacía y se vuelve a leer sin filas", async () => {
    const tpl = await importTemplate();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(tpl as unknown as ExcelJS.Buffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Pacientes", "Instrucciones"]);
    expect((wb.getWorksheet("Pacientes")!.getRow(1).values as string[]).slice(1)).toEqual(
      IMPORT_COLUMNS.map((c) => c.header),
    );
    await expect(readImportFile(tpl, "plantilla.xlsx")).rejects.toThrow("no tiene filas");
  });
  it("rechaza otros formatos, archivos dañados y planillas sin las columnas obligatorias", async () => {
    await expect(readImportFile(Buffer.from("hc,nombre"), "datos.csv")).rejects.toBeInstanceOf(
      ImportFileError,
    );
    await expect(readImportFile(Buffer.from("PK no es zip"), "datos.xlsx")).rejects.toThrow("dañado");
    await expect(readImportFile(await xlsx([["x"]], ["hc", "nombre"]), "d.xlsx")).rejects.toThrow(
      "Faltan columnas obligatorias: sexo, fecha_nacimiento",
    );
  });
  it("encabezados con mayúsculas o tildes, celdas de fecha y fórmulas; ignora columnas extra", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Pacientes");
    ws.addRow(["HC", "Nombre", "Sexo", "Fecha nacimiento", "Peso_g", "Observaciones"]);
    ws.addRow([
      "HC-1",
      "RN Ficticio",
      "F",
      new Date(Date.UTC(2026, 10, 20)),
      { formula: "2000+640", result: 2640 },
      "x",
    ]);
    const r = await readImportFile(Buffer.from(await wb.xlsx.writeBuffer()), "d.xlsx");
    expect(r.ignoredColumns).toEqual(["Observaciones"]);
    expect(r.rows[0]!.cells).toMatchObject({ hc: "HC-1", peso_g: 2640 });
    expect(r.rows[0]!.cells.fecha_nacimiento).toBeInstanceOf(Date);
  });
});

describe.skipIf(!hasDb)("lote de importación", () => {
  const db = testPrisma();
  let actor: Actor;
  afterAll(() => db.$disconnect());
  beforeEach(async () => {
    await resetDb(db);
    await db.$executeRawUnsafe('DELETE FROM "clinical_documents"');
    const u = await db.user.create({
      data: {
        username: "guardia",
        fullName: "Guardia",
        role: Role.ON_CALL_PHYSICIAN,
        passwordHash: await hashPassword("x".repeat(12)),
      },
    });
    actor = { userId: u.id, role: u.role };
    await db.sector.createMany({ data: [{ id: "UTI2", name: "UTI 2", rank: 3, capacity: 8 }] });
  });

  /** Paciente ficticio existente: HC-91355, M, 22/11/2026, temperatura 36,5. */
  async function existingPatient() {
    const a = await createQuickAdmission(
      db,
      actor,
      {
        fullName: "RN Ficticio Existente",
        hc: "HC-91355",
        sex: "M",
        birthDate: "2026-11-22",
        sectorId: "UTI2",
      },
      client,
    );
    const adm = await loadAdmission(db, a.id);
    const s = adm!.raw.sections.find((x) => x.section === TEMP_SECTION)!;
    await saveSection(
      db,
      actor,
      a.id,
      TEMP_SECTION,
      { ...(s.data as object), tempC: 36.5 },
      s.version,
      client,
    );
    return a;
  }

  // Igual que el lote de ejemplo de la maqueta: un alta, una actualización verificada y un bloqueo 3-ID.
  const SAMPLE = [
    [
      "HC-91402",
      "RN Ficticio Nuevo",
      "Madre Ficticia",
      "F",
      "21/11/2026",
      36,
      4,
      2640,
      "Intermedios",
      "",
      "",
      "",
    ],
    ["HC-91355", "RN Ficticio Existente", "", "M", "22/11/2026", "", "", "", "", "", "36,7", 30],
    ["HC-91355", "", "", "F", "22/11/2026", "", "", "", "", "", "", ""],
  ];

  it("alta, actualización verificada y bloqueo; nada se guarda hasta confirmar", async () => {
    const a = await existingPatient();
    // La tercera fila usa la HC del existente con otro sexo → bloqueo (en otro archivo: una HC
    // repetida en la misma planilla es un error).
    const rows = SAMPLE;
    const file = await xlsx(rows.slice(0, 2));
    const { id } = await createBatch(db, actor, "censo_semana47.xlsx", file, TODAY, client);
    let b = (await loadBatch(db, id))!;
    expect(b.rows.map((r) => [r.rowNumber, r.kind, r.decision])).toEqual([
      [2, "create", "pending"],
      [3, "update", "pending"],
    ]);
    expect(b.rows[1]!.changes.map((c) => [c.key, c.current, c.proposed])).toEqual([
      ["tempC", 36.5, 36.7],
      ["maternalAge", null, 30],
    ]);
    expect(await db.admission.count()).toBe(1);
    // Una sección con varias claves (jsonb las guarda en otro orden que el esquema): guardar otra
    // sección no debe reescribirla ni subirle la versión.
    const ident = await db.recordSection.findUniqueOrThrow({
      where: { admissionId_section: { admissionId: a.id, section: "identificacion" } },
    });
    await db.recordSection.update({
      where: { admissionId_section: { admissionId: a.id, section: "identificacion" } },
      data: { data: { ...(ident.data as object), fatherName: "Padre Ficticio", motherDni: "00.000.000" } },
    });

    const blockedFile = await xlsx([rows[2]!]);
    const blocked = await createBatch(db, actor, "otro.xlsx", blockedFile, TODAY, client);
    const bb = (await loadBatch(db, blocked.id))!;
    expect(bb.rows[0]!.kind).toBe("blocked");
    expect(bb.rows[0]!.decision).toBe("rejected");
    await expect(decideRow(db, blocked.id, bb.rows[0]!.id, "approved")).rejects.toThrow(
      "Solo se aprueban altas nuevas",
    );

    for (const r of b.rows) await decideRow(db, id, r.id, "approved");
    const res = await commitBatch(db, actor, id, client, new Date("2026-12-02T12:00:00Z"));
    expect(res).toEqual({ created: 1, updated: 1, failed: 0 });

    b = (await loadBatch(db, id))!;
    expect(b.status).toBe("committed");
    const newCode = b.rows[0]!.resultCode!;
    expect(newCode).toMatch(/^NEO-2026-\d{6}$/);
    const created = (await db.admission.findUnique({ where: { code: newCode } }))!;
    const rec = (await loadAdmission(db, created.id))!.record;
    expect(rec.fullName).toBe("RN Ficticio Nuevo");
    // Planilla vieja con «Intermedios»: se lee como UTI 2.
    expect(rec.sector).toBe("UTI2");
    expect(rec.values).toMatchObject({
      hc: "HC-91402",
      sex: "F",
      birthDate: "2026-11-21",
      gaWeeks: 36,
      gaDays: 4,
      birthWeight: 2640,
      motherName: "Madre Ficticia",
    });
    // Lo vacío queda vacío: no se completa la fecha de ingreso ni la temperatura.
    expect(rec.values.admitDate).toBeUndefined();
    expect(rec.values.tempC).toBeUndefined();

    const upd = (await loadAdmission(db, a.id))!.record;
    expect(upd.values).toMatchObject({ tempC: 36.7, maternalAge: 30 });
    expect(upd.fullName).toBe("RN Ficticio Existente");
    const identAfter = await db.recordSection.findUniqueOrThrow({
      where: { admissionId_section: { admissionId: a.id, section: "identificacion" } },
    });
    expect(identAfter.version).toBe(ident.version);

    const audits = await db.auditLog.findMany({ where: { entityId: id }, orderBy: { id: "asc" } });
    expect(audits.map((x) => x.action)).toEqual(["import.batch_uploaded", "import.batch_committed"]);
    expect(audits[1]!.diff).toMatchObject({ created: [newCode], updated: [a.code], failed: 0 });
    // No se confirma dos veces.
    await expect(commitBatch(db, actor, id, client)).rejects.toThrow("ya se cerró");
  });

  it("si la ficha cambió después de revisar, la fila no se aplica y queda anotada", async () => {
    const a = await existingPatient();
    const { id } = await createBatch(db, actor, "l.xlsx", await xlsx([SAMPLE[1]!]), TODAY, client);
    const row = (await loadBatch(db, id))!.rows[0]!;
    await decideRow(db, id, row.id, "approved");
    const adm = (await loadAdmission(db, a.id))!;
    const s = adm.raw.sections.find((x) => x.section === TEMP_SECTION)!;
    await saveSection(
      db,
      actor,
      a.id,
      TEMP_SECTION,
      { ...(s.data as object), tempC: 36.9 },
      s.version,
      client,
    );
    expect(await commitBatch(db, actor, id, client)).toEqual({ created: 0, updated: 0, failed: 1 });
    const after = (await loadBatch(db, id))!.rows[0]!;
    expect(after.resultCode).toBeNull();
    expect(after.issues.at(-1)!.text).toMatch(
      /^Al confirmar: La ficha cambió desde la revisión \(Temperatura/,
    );
    expect((await loadAdmission(db, a.id))!.record.values.tempC).toBe(36.9);
  });

  it("filas rechazadas o pendientes no se aplican; descartar borra las filas leídas", async () => {
    const { id } = await createBatch(db, actor, "l.xlsx", await xlsx([SAMPLE[0]!]), TODAY, client);
    expect(await commitBatch(db, actor, id, client)).toEqual({ created: 0, updated: 0, failed: 0 });
    expect(await db.admission.count()).toBe(0);

    const second = await createBatch(db, actor, "l2.xlsx", await xlsx([SAMPLE[0]!]), TODAY, client);
    await discardBatch(db, actor, second.id, client);
    const b = (await loadBatch(db, second.id))!;
    expect(b.status).toBe("discarded");
    expect(b.rows).toEqual([]);
    await expect(decideRow(db, second.id, "x", "approved")).rejects.toThrow("ya se cerró");
  });
});
