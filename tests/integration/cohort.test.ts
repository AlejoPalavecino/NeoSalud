import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CARDS, computeIndicators, monthsOf, periodOf } from "@/clinical-engine/indicators";
import { computeStatistics } from "@/clinical-engine/statistics";
import { receptionKpis } from "@/clinical-engine/receptions";
import { loadAdmissions } from "@/server/clinical/record";
import { listReceptions } from "@/server/receptions/service";
import { seedCohort } from "../../prisma/seed-cohort";
import { preparedPatients, maqueta } from "../contrast/records";
import { loadIndicatorModel } from "@/server/stats/dashboard";
import { hasDb, resetDb, testPrisma } from "./db";

// La cohorte ficticia cargada en la base, leída por el servidor, da las mismas estadísticas que la maqueta.

describe.skipIf(!hasDb)("cohorte ficticia en la base", () => {
  const db = testPrisma();
  beforeAll(async () => {
    await resetDb(db);
    await db.$executeRawUnsafe('ALTER TABLE "clinical_documents" DISABLE TRIGGER clinical_documents_firmado');
    await db.$executeRawUnsafe('DELETE FROM "clinical_documents"');
    await db.$executeRawUnsafe('ALTER TABLE "clinical_documents" ENABLE TRIGGER clinical_documents_firmado');
    await seedCohort(db);
  });
  afterAll(() => db.$disconnect());

  it("carga 30 internaciones y es idempotente", async () => {
    expect(await db.admission.count()).toBe(30);
    expect((await seedCohort(db)).created).toBe(0);
    expect(await db.admission.count()).toBe(30);
  });

  it("libro de recepciones: mismas filas, vínculos e indicadores que la maqueta (PED-05)", async () => {
    const names = (maqueta.data.createSeedState().users ?? [])
      .filter((u: { name: string }) => /^(Dra?\.)/.test(u.name))
      .map((u: { name: string }) => u.name);
    type MaquetaReception = {
      id: string;
      destination: string;
      patientId: string;
      f: Record<string, unknown>;
    };
    const book = maqueta.cohort.generateReceptions(preparedPatients(), names) as MaquetaReception[];
    // Los meses anteriores siguen la numeración del año (scripts/export-demo-cohort.ts).
    const older = (
      maqueta.cohort.generateReceptionHistory(preparedPatients(), names) as MaquetaReception[]
    ).map((r, i) => ({ ...r, id: `REC-2026-${String(book.length + 1 + i).padStart(4, "0")}` }));
    const m = [...book, ...older];
    const list = await listReceptions(db);
    expect(list.map((r) => r.code).sort()).toEqual(m.map((r) => r.id).sort());
    expect(
      list
        .filter((r) => r.admission)
        .map((r) => `${r.code}>${r.admission!.code}`)
        .sort(),
    ).toEqual(
      m
        .filter((r) => r.patientId)
        .map((r) => `${r.id}>${r.patientId}`)
        .sort(),
    );
    const mk = receptionKpis(m.map((r) => ({ destination: r.destination, values: r.f })));
    expect(receptionKpis(list)).toEqual(mk);
    expect(mk.total).toBeGreaterThan(0);
    expect((await seedCohort(db)).receptions).toBe(m.length);
    expect(await db.reception.count()).toBe(m.length);
  });

  it("tablero desde la base igual al de la maqueta (PED-66)", async () => {
    const names = (maqueta.data.createSeedState().users ?? [])
      .filter((u: { name: string }) => /^(Dra?\.)/.test(u.name))
      .map((u: { name: string }) => u.name);
    const patients = preparedPatients();
    const receptions = [
      ...maqueta.cohort.generateReceptions(patients, names),
      ...maqueta.cohort.generateReceptionHistory(patients, names),
    ];
    const beds = [
      { from: null, beds: 12 },
      { from: "2026-11-10", beds: 10 },
    ];
    const I = maqueta.indicators;
    const mk = I.build({
      patients,
      receptions,
      beds: beds.map((b) => ({ ...b, from: b.from ?? "" })),
      today: "2026-11-22",
    });
    const model = await loadIndicatorModel(db, beds, "2026-11-22");
    expect(monthsOf(model)).toEqual(I.monthsOf(mk));
    expect(model.bookGap).toBe(0);
    for (const kind of ["month", "ytd", "r12"] as const) {
      const a = computeIndicators(model, periodOf(model, kind, "2026-11"));
      const b = I.compute(mk, I.periodOf(mk, kind, "2026-11"), {});
      for (const [code] of CARDS)
        expect([kind, code, a[code].value, a[code].n, a[code].d]).toEqual([
          kind,
          code,
          b[code].value,
          b[code].n,
          b[code].d,
        ]);
    }
  });

  it("estadísticas desde la base iguales a la maqueta", async () => {
    const records = (await loadAdmissions(db)).map((a) => a.record);
    for (const f of [
      {},
      { gaGroup: "<28" as const },
      { outcome: "desenlace" as const },
      { weightGroup: "<1500" as const },
    ])
      expect(computeStatistics(records, f, "2026-11-22"), JSON.stringify(f)).toEqual(
        maqueta.engine.computeStatistics(preparedPatients(), f),
      );
  });

  it("nivel de cuidados, recorrido y aislamiento iguales a la maqueta", async () => {
    const byCode = new Map((await loadAdmissions(db)).map((a) => [a.record.code, a.record]));
    const levels = await db.sector.findMany({ orderBy: { rank: "asc" } });
    expect(levels.map((l) => [l.id, l.rank])).toEqual([
      ["UCI", 1],
      ["UTI1", 2],
      ["UTI2", 3],
      ["CE", 4],
    ]);
    let isolated = 0;
    for (const p of preparedPatients()) {
      const r = byCode.get(p.id)!;
      expect(r.sector, p.id).toBe(p.sector || null);
      expect(r.levelHistory, p.id).toEqual(
        p.levelHistory.map((h: { date: string; level: string; from?: string; reason: string }) => ({
          date: h.date,
          level: h.level,
          from: h.from ?? null,
          reason: h.reason,
        })),
      );
      expect(r.isolation, p.id).toEqual(
        p.isolation.active
          ? {
              active: true,
              types: p.isolation.types,
              reason: p.isolation.reason || null,
              since: p.isolation.since,
            }
          : { active: false, types: [], reason: null, since: null },
      );
      if (p.isolation.active) isolated++;
    }
    expect(isolated).toBeGreaterThan(0);
  });

  it("los firmados de la maqueta quedan firmados, sin marcadores pendientes, y no se pueden modificar", async () => {
    const signed = await db.clinicalDocument.findMany({ where: { status: "validated" } });
    expect(signed.length).toBeGreaterThan(0);
    for (const d of signed) expect(d.body).not.toContain("_____");
    await expect(
      db.clinicalDocument.update({ where: { id: signed[0]!.id }, data: { body: "cambiado" } }),
    ).rejects.toThrow(/no se modifica/);
  });

  it("el correlativo sigue después del último código cargado", async () => {
    expect((await db.admissionCounter.findUnique({ where: { year: 2026 } }))?.last).toBe(30);
  });
});
