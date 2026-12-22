import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { Role } from "@/generated/prisma/enums";
import { createQuickAdmission, saveSection, VersionConflictError } from "@/server/clinical/census";
import { deleteEvent, EventRuleError, saveEvent, saveSeriesRow } from "@/server/clinical/events";
import { loadAdmission } from "@/server/clinical/record";
import { hashPassword } from "@/server/security/password";
import { hasDb, resetDb, testPrisma } from "./db";

const client = { ip: "10.0.0.5", userAgent: "vitest" };

describe.skipIf(!hasDb)("cronologías y tablas seriadas", () => {
  const db = testPrisma();
  let actor: { userId: string; role: Role };
  let admissionId: string;
  afterAll(() => db.$disconnect());
  beforeEach(async () => {
    await resetDb(db);
    const u = await db.user.create({
      data: {
        username: "enf",
        fullName: "Enfermería",
        role: Role.NURSING,
        passwordHash: await hashPassword("x".repeat(12)),
      },
    });
    actor = { userId: u.id, role: u.role };
    ({ id: admissionId } = await createQuickAdmission(
      db,
      actor,
      { fullName: "RN", birthDate: "2026-11-01", gaWeeks: 27, birthWeight: 900 },
      client,
    ));
  });

  it("alta, edición con versión y eliminación auditadas; el motor normaliza el día de vida", async () => {
    const e = await saveEvent(
      db,
      actor,
      admissionId,
      "resp",
      { date: "2026-11-01", modality: "CPAP", fio2: "35", peep: "6" },
      null,
      client,
    );
    let rec = (await loadAdmission(db, admissionId))!.record;
    expect(rec.timelines.resp[0]).toMatchObject({ day: 0, modality: "CPAP", fio2: 35, peep: 6 });

    const e2 = await saveEvent(
      db,
      actor,
      admissionId,
      "resp",
      { date: "2026-11-01", modality: "CN", fio2: "30", flow: "1,5", peep: "6" },
      { id: e.id, version: 1 },
      client,
    );
    expect(e2.version).toBe(2);
    rec = (await loadAdmission(db, admissionId))!.record;
    // PEEP no corresponde a cánula: se descartó.
    expect(rec.timelines.resp[0]).toMatchObject({ modality: "CN", flow: 1.5 });
    expect(rec.timelines.resp[0]!.peep).toBeUndefined();

    await expect(
      saveEvent(
        db,
        actor,
        admissionId,
        "resp",
        { date: "2026-11-01", modality: "AA" },
        { id: e.id, version: 1 },
        client,
      ),
    ).rejects.toBeInstanceOf(VersionConflictError);

    await deleteEvent(db, actor, admissionId, e.id, client);
    expect((await loadAdmission(db, admissionId))!.record.timelines.resp).toEqual([]);
    const actions = (
      await db.auditLog.findMany({
        where: { action: { startsWith: "event." } },
        orderBy: { id: "desc" },
        take: 3,
      })
    ).map((a) => a.action);
    expect(actions).toEqual(["event.deleted", "event.updated", "event.created"]);
  });

  it("valida obligatorios, opciones y fechas de catéteres", async () => {
    await expect(
      saveEvent(db, actor, admissionId, "nutr", { date: "2026-11-02" }, null, client),
    ).rejects.toThrow(/Falta completar: Evento/);
    await expect(
      saveEvent(db, actor, admissionId, "nutr", { date: "2026-11-02", event: "Inventado" }, null, client),
    ).rejects.toThrow();
    await expect(
      saveEvent(
        db,
        actor,
        admissionId,
        "cath",
        { type: "PICC", insertDate: "2026-11-10", removeDate: "2026-11-05" },
        null,
        client,
      ),
    ).rejects.toBeInstanceOf(EventRuleError);
    const c = await saveEvent(
      db,
      actor,
      admissionId,
      "cath",
      { type: "CVU", insertDate: "2026-11-01", removeDate: "2026-11-08", reason: "Fin de uso" },
      null,
      client,
    );
    expect((await loadAdmission(db, admissionId))!.record.timelines.cath[0]).toMatchObject({
      insertDay: 0,
      removeDay: 7,
    });
    // Sin fecha de retiro, el motivo de retiro se descarta.
    await saveEvent(
      db,
      actor,
      admissionId,
      "cath",
      { type: "CVU", insertDate: "2026-11-01", reason: "Fin de uso" },
      { id: c.id, version: 1 },
      client,
    );
    expect((await loadAdmission(db, admissionId))!.record.timelines.cath[0]!.reason).toBeUndefined();
  });

  it("tablas seriadas: guarda filas, vacía las que quedan sin datos y controla la versión", async () => {
    const r1 = await saveSeriesRow(
      db,
      actor,
      admissionId,
      "growth",
      "d7",
      { date: "2026-11-08", weight: "850", length: "" },
      0,
      client,
    );
    expect(r1.data.growth).toEqual({ d7: { date: "2026-11-08", weight: 850 } });
    await expect(
      saveSeriesRow(db, actor, admissionId, "growth", "d7", { weight: "860" }, 0, client),
    ).rejects.toBeInstanceOf(VersionConflictError);
    const r2 = await saveSeriesRow(
      db,
      actor,
      admissionId,
      "growth",
      "d7",
      { date: "", weight: "" },
      1,
      client,
    );
    expect(r2.data.growth).toEqual({});
    await expect(saveSeriesRow(db, actor, admissionId, "labs", "d16", {}, 2, client)).rejects.toBeInstanceOf(
      EventRuleError,
    );
    await expect(
      saveSeriesRow(db, actor, admissionId, "labs", "d15", { hto: "abc" }, 2, client),
    ).rejects.toThrow();
    // No se mezclan con los valores de la ficha.
    expect(Object.keys((await loadAdmission(db, admissionId))!.record.values)).not.toContain("growth");
  });

  it("diagnóstico por sistema: guarda solo fecha, texto y observaciones; códigos y sistema se derivan", async () => {
    // Un cliente que manda sistema o códigos no los impone: se descartan y se derivan del catálogo.
    const e = await saveEvent(
      db,
      actor,
      admissionId,
      "dxNeuro",
      {
        date: "2026-11-03",
        dx: "  encefalopatia hipoxico-isquemica del recien nacido ",
        notes: "Sarnat II",
        system: "Respiratorio",
        cie: "Z99.9",
      },
      null,
      client,
    );
    const row = await db.clinicalEvent.findUniqueOrThrow({ where: { id: e.id } });
    expect(row.kind).toBe("dxNeuro");
    expect(Object.keys(row.data as object).sort()).toEqual(["date", "dx", "notes"]);
    let rec = (await loadAdmission(db, admissionId))!.record;
    expect(rec.timelines.dxNeuro[0]).toMatchObject({
      day: 2,
      system: "Neurológico",
      dx: "Encefalopatía hipóxico-isquémica del recién nacido",
      cie: "P91.6",
    });
    expect(rec.timelines.dxResp).toEqual([]);

    // Texto libre: sin código.
    await saveEvent(
      db,
      actor,
      admissionId,
      "dxNeuro",
      { date: "2026-11-04", dx: "Convulsiones neonatales" },
      null,
      client,
    );
    rec = (await loadAdmission(db, admissionId))!.record;
    expect(rec.timelines.dxNeuro.find((r) => r.dx === "Convulsiones neonatales")).toMatchObject({
      cie: null,
      snomed: null,
    });

    // Sin diagnóstico no se guarda.
    await expect(
      saveEvent(db, actor, admissionId, "dxNeuro", { date: "2026-11-04", dx: "   " }, null, client),
    ).rejects.toThrow(/Falta completar: Diagnóstico/);
  });

  // MEC-B (docs/12 corte 3): evento migrado de una pregunta vieja, sin fecha (D15, D22).
  it("un evento migrado sin fecha se edita sin inventar la fecha y conserva su procedencia", async () => {
    const migrated = await db.clinicalEvent.create({
      data: { admissionId, kind: "metab", data: { alteration: "Hipoglucemia", migrated: "Sí" } },
    });
    let rec = (await loadAdmission(db, admissionId))!.record;
    expect(rec.timelines.metab[0]).toMatchObject({ alteration: "Hipoglucemia", migrated: "Sí" });

    // El formulario no manda la marca: el servidor la toma del registro guardado.
    await saveEvent(
      db,
      actor,
      admissionId,
      "metab",
      { alteration: "Hipoglucemia", bolus: "Sí" },
      { id: migrated.id, version: 1 },
      client,
    );
    await saveEvent(
      db,
      actor,
      admissionId,
      "metab",
      { alteration: "Hipoglucemia", bolus: "Sí", flowUp: "No" },
      { id: migrated.id, version: 2 },
      client,
    );
    rec = (await loadAdmission(db, admissionId))!.record;
    expect(rec.timelines.metab[0]).toMatchObject({ bolus: "Sí", flowUp: "No", migrated: "Sí" });
    expect(rec.timelines.metab[0]!.date).toBeUndefined();

    // Un evento nuevo sigue pidiendo la fecha y no puede declararse migrado.
    await expect(
      saveEvent(
        db,
        actor,
        admissionId,
        "metab",
        { alteration: "Hiponatremia", migrated: "Sí" },
        null,
        client,
      ),
    ).rejects.toThrow(/Falta completar: Fecha/);
  });

  it("la dilatación ventricular se pregunta con imágenes y se descarta, auditada, al borrar la última (D20)", async () => {
    const study = await saveEvent(
      db,
      actor,
      admissionId,
      "neuroimg",
      { date: "2026-11-03", type: "Ecografía cerebral", usFinding: "HIV grado III" },
      null,
      client,
    );
    // Un EEG en la misma cronología no abre ni sostiene la pregunta (docs/13 PED-27).
    await saveEvent(
      db,
      actor,
      admissionId,
      "neuroimg",
      { date: "2026-11-03", type: "EEGa", eegFinding: "Con crisis eléctricas" },
      null,
      client,
    );
    // Sin imágenes la pregunta no existe; con una, se guarda.
    await saveSection(db, actor, admissionId, "h-neuroimg", { "neuro.hydrocephalus": "No" }, 0, client);
    let rec = (await loadAdmission(db, admissionId))!.record;
    expect(rec.values["neuro.hydrocephalus"]).toBe("No");

    await deleteEvent(db, actor, admissionId, study.id, client);
    rec = (await loadAdmission(db, admissionId))!.record;
    expect(rec.values["neuro.hydrocephalus"]).toBeUndefined();
    const audit = await db.auditLog.findFirst({
      where: { action: "record.branch_discarded" },
      orderBy: { id: "desc" },
    });
    expect(JSON.stringify(audit?.diff)).toContain("neuro.hydrocephalus");

    // Solo con el EEG, guardarla de nuevo no la deja huérfana.
    const r = await saveSection(
      db,
      actor,
      admissionId,
      "h-neuroimg",
      { "neuro.hydrocephalus": "Sí" },
      (await db.recordSection.findFirst({ where: { admissionId, section: "h-neuroimg" } }))!.version,
      client,
    );
    expect(r.discarded.map((d) => d.key)).toContain("neuro.hydrocephalus");
  });
});
