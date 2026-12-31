import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { SheetBlock } from "@/clinical-engine/indication-sheet";
import { Role } from "@/generated/prisma/enums";
import { createQuickAdmission } from "@/server/clinical/census";
import { generateAdmissionDocument } from "@/server/clinical/documents";
import { indicationsDownload, NoIndicationsError } from "@/server/clinical/downloads";
import { loadSheet, resetSheet, saveSheet, SheetRuleError } from "@/server/clinical/indication-sheet";
import { todayAR } from "@/server/clinical/today";
import { hasDb, resetDb, testPrisma } from "./db";

// Hoja de indicaciones editable (docs/17 PED-59): se arma con el ingreso, se guarda aparte con versión y
// auditoría, y las descargas salen con lo editado. Casos ficticios.

const client = { ip: "10.0.0.8", userAgent: "vitest" };
const TEXT = [
  "FEN:",
  "PHP 60 ml/kg/día, flujo 4 mg/kg/min",
  "Indicaciones farmacológicas:",
  "Cafeína: carga 20 mg/kg; mantenimiento 10 mg/kg/día",
].join("\n");

describe.skipIf(!hasDb)("hoja de indicaciones editable", () => {
  const db = testPrisma();
  let actor: { userId: string; role: Role };
  let admissionId: string;
  let code: string;
  afterAll(() => db.$disconnect());
  beforeEach(async () => {
    await resetDb(db);
    await db.sector.create({ data: { id: "UCI", name: "UCI", rank: 1 } });
    await db.indicationTemplate.create({
      data: { id: "tpl-uci", name: "Modelo UCI", text: TEXT, kind: "base", levels: ["UCI"] },
    });
    const u = await db.user.create({
      data: {
        username: "planta",
        fullName: "Dra. Planta",
        role: Role.STAFF_NEONATOLOGIST,
        passwordHash: "x",
      },
    });
    actor = { userId: u.id, role: u.role };
    ({ id: admissionId, code } = await createQuickAdmission(
      db,
      actor,
      {
        fullName: "RN Hoja <Ficticio>",
        sectorId: "UCI",
        gaWeeks: 30,
        gaDays: 0,
        birthWeight: 1200,
        birthDate: todayAR(),
      },
      client,
    ));
  });

  /** Copia de los bloques con un cambio en un renglón de medicación. */
  const withMed = (blocks: SheetBlock[], i: number, patch: Partial<SheetBlock["rows"][number]>) =>
    blocks.map((b) =>
      b.id === "meds" ? { ...b, rows: b.rows.map((r, k) => (k === i ? { ...r, ...patch } : r)) } : b,
    );

  it("nace del ingreso y se guarda aparte, con versión y auditoría; el ingreso no cambia", async () => {
    expect(await loadSheet(db, code)).toBeNull();
    expect(await loadSheet(db, "NEO-0000-000000")).toBeUndefined();
    const doc = await generateAdmissionDocument(db, actor, admissionId, client);
    const first = (await loadSheet(db, code))!;
    expect(first).toMatchObject({
      version: 0,
      saved: null,
      stale: false,
      signed: false,
      active: true,
      weight: { kind: "nacimiento", grams: 1200, needsConfirmation: false },
    });
    const meds = first.blocks.find((b) => b.id === "meds")!;
    expect(meds.rows.slice(0, 2).map((r) => [r.name, r.detail])).toEqual([
      ["Cafeína (carga)", "20 mg/kg"],
      ["Cafeína (mantenimiento)", "10 mg/kg/día"],
    ]);

    const start = new Date();
    const edited = await saveSheet(
      db,
      actor,
      code,
      {
        blocks: withMed(first.blocks, 0, { detail: "24 mg (20 mg/kg)", route: "IV", hours: [2, 6], w: 1200 }),
        source: first.source,
        version: 0,
      },
      client,
    );
    expect(edited).toMatchObject({ version: 1, saved: { by: "Dra. Planta" } });
    // Los horarios quedan en el orden de la hoja, que empieza a las 6.
    expect(edited.blocks.find((b) => b.id === "meds")!.rows[0]).toMatchObject({ hours: [6, 2], w: 1200 });
    const log = await db.auditLog.findFirstOrThrow({
      where: { action: "indications.sheet_saved", at: { gte: start } },
    });
    expect(log).toMatchObject({ entityId: code, userId: actor.userId });
    expect((log.diff as { changes: string[] }).changes).toEqual([
      "Medicación 1 · dosis / detalle: 20 mg/kg → 24 mg (20 mg/kg)",
      "Medicación 1 · vía: vacío → IV",
      "Medicación 1 · horarios: vacío → 6, 2",
    ]);
    const after = await db.clinicalDocument.findUniqueOrThrow({ where: { id: doc.id } });
    expect(after.body).toBe(doc.body);

    // Guardar lo mismo no escribe ni audita.
    const again = await saveSheet(
      db,
      actor,
      code,
      { blocks: edited.blocks, source: edited.source, version: 1 },
      client,
    );
    expect(again.version).toBe(1);
  });

  it("no pisa lo que guardó otra persona, ni mezcla con un ingreso que cambió", async () => {
    const doc = await generateAdmissionDocument(db, actor, admissionId, client);
    const v = (await loadSheet(db, code))!;
    const save = (detail: string, version: number) =>
      saveSheet(
        db,
        actor,
        code,
        { blocks: withMed(v.blocks, 0, { detail }), source: v.source, version },
        client,
      );
    const change = () =>
      db.clinicalDocument.update({
        where: { id: doc.id },
        data: { body: doc.body.replace("60 ml/kg/día", "80 ml/kg/día") },
      });
    await change();
    await expect(save("24 mg", 0)).rejects.toThrow(/Cambiaron las indicaciones del ingreso/);
    await db.clinicalDocument.update({ where: { id: doc.id }, data: { body: doc.body } });

    // Dos guardados a la vez sobre la misma versión: entra uno solo.
    const both = await Promise.allSettled([save("24 mg", 0), save("30 mg", 0)]);
    expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    await expect(save("36 mg", 0)).rejects.toThrow(/Otra persona editó la hoja/);
    expect((await loadSheet(db, code))!.version).toBe(1);

    // Ya editada, si el ingreso cambia la hoja queda como está y avisa.
    await change();
    expect(await loadSheet(db, code)).toMatchObject({ stale: true, version: 1 });
  });

  it("vuelve a traer las indicaciones del ingreso y deja constancia de lo descartado", async () => {
    await generateAdmissionDocument(db, actor, admissionId, client);
    const v = (await loadSheet(db, code))!;
    await saveSheet(
      db,
      actor,
      code,
      { blocks: withMed(v.blocks, 0, { route: "IV" }), source: v.source, version: 0 },
      client,
    );
    const start = new Date();
    const back = await resetSheet(db, actor, code, 1, client);
    expect(back).toMatchObject({ saved: null, stale: false, version: 2, blocks: v.blocks });
    const log = await db.auditLog.findFirstOrThrow({
      where: { action: "indications.sheet_reset", at: { gte: start } },
    });
    expect(log.diff).toMatchObject({
      editedBy: "Dra. Planta",
      discarded: ["Medicación 1 · vía: vacío → IV"],
    });
    // Se puede volver a editar desde ahí.
    const next = await saveSheet(
      db,
      actor,
      code,
      { blocks: withMed(back.blocks, 1, { every: "24" }), source: back.source, version: 2 },
      client,
    );
    expect(next.version).toBe(3);
  });

  it("rechaza hojas mal armadas y pacientes egresados", async () => {
    await generateAdmissionDocument(db, actor, admissionId, client);
    const v = (await loadSheet(db, code))!;
    const save = (blocks: unknown) =>
      saveSheet(db, actor, code, { blocks, source: v.source, version: 0 }, client);
    await expect(save(v.blocks.slice(1))).rejects.toThrow(/cinco bloques/);
    await expect(save(withMed(v.blocks, 0, { hours: [24] }))).rejects.toThrow();
    await expect(save(withMed(v.blocks, 0, { name: "x".repeat(2001) }))).rejects.toThrow(/demasiado largo/);
    await expect(save(v.blocks.map((b) => (b.id === "fen" ? { ...b, rows: [] } : b)))).rejects.toThrow(
      SheetRuleError,
    );
    // Los rótulos fijos salen del servidor.
    const renamed = v.blocks.map((b) =>
      b.id === "fen" ? { ...b, title: "x", rows: b.rows.map((r) => ({ ...r, label: "x" })) } : b,
    );
    expect((await save(renamed)).version).toBe(0);

    await db.admission.update({ where: { id: admissionId }, data: { status: "egresado" } });
    await expect(save(withMed(v.blocks, 0, { route: "IV" }))).rejects.toThrow(/ya egresó/);
    expect(await loadSheet(db, code)).toMatchObject({ active: false });
  });

  it("descargas: PDF y Word salen con lo editado; sin ingreso con sección 6, no hay hoja", async () => {
    await expect(indicationsDownload(db, code)).rejects.toThrow(NoIndicationsError);
    const doc = await generateAdmissionDocument(db, actor, admissionId, client);
    const v = (await loadSheet(db, code))!;
    const before = (await indicationsDownload(db, code))!;
    expect(before.audit).toEqual({ document: doc.id, status: "draft", edited: "no" });
    await saveSheet(
      db,
      actor,
      code,
      {
        blocks: withMed(v.blocks, 0, { detail: "24 mg (20 mg/kg)", route: "IV", hours: [6] }),
        source: v.source,
        version: 0,
      },
      client,
    );
    const d = (await indicationsDownload(db, code))!;
    expect(d.file).toBe(`${code}-indicaciones-borrador`);
    expect(d.audit).toEqual({ document: doc.id, status: "draft", edited: "v1" });
    expect(d.output.text).toContain("- Cafeína (carga): 24 mg (20 mg/kg) · Vía IV · Horarios: 6 h");
    expect(d.output.text).toContain("BORRADOR. SIN VALIDAR");
    expect(d.output.html).toContain("24 mg (20 mg/kg)");
    expect(d.output.html).toContain('<td class="if-slotShift">X</td>');
    expect(d.output.html).toContain("RN Hoja &lt;Ficticio&gt;");
    expect(await indicationsDownload(db, "NEO-0000-000000")).toBeNull();
  });
});
