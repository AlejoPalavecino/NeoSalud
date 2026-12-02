import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { computeStatistics } from "@/clinical-engine/statistics";
import { loadAdmissions } from "@/server/clinical/record";
import { seedCohort } from "../../prisma/seed-cohort";
import { preparedPatients, maqueta } from "../contrast/records";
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
