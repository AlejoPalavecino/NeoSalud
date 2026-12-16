import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { Role } from "@/generated/prisma/enums";
import {
  ClinicalRuleError,
  createQuickAdmission,
  saveSection,
  VersionConflictError,
  type Actor,
} from "@/server/clinical/census";
import { loadAdmission } from "@/server/clinical/record";
import { hashPassword } from "@/server/security/password";
import { hasDb, resetDb, testPrisma } from "./db";

const client = { ip: "10.0.0.2", userAgent: "vitest" };

describe.skipIf(!hasDb)("censo e internaciones", () => {
  const db = testPrisma();
  let actor: Actor;
  afterAll(() => db.$disconnect());
  beforeEach(async () => {
    await resetDb(db);
    // Documentos firmados no se borran (trigger); en tests no hay firmados.
    await db.$executeRawUnsafe('DELETE FROM "clinical_documents"');
    const u = await db.user.create({
      data: {
        username: "planta",
        fullName: "Planta",
        role: Role.STAFF_NEONATOLOGIST,
        passwordHash: await hashPassword("x".repeat(12)),
      },
    });
    actor = { userId: u.id, role: u.role };
    await db.sector.createMany({
      data: [
        { id: "UCIN", name: "UCIN" },
        { id: "Intermedios", name: "Intermedios" },
      ],
    });
  });

  it("el correlativo no salta ni se repite con 20 altas simultáneas", async () => {
    const now = new Date("2026-12-02T12:00:00Z");
    const created = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        createQuickAdmission(db, actor, { fullName: `RN ${i}` }, client, now),
      ),
    );
    const codes = created.map((c) => c.code).sort();
    expect(codes).toEqual(Array.from({ length: 20 }, (_, i) => `NEO-2026-${String(i + 1).padStart(6, "0")}`));
  });

  it("ingreso rápido: solo nombre obligatorio, el resto queda sin dato, y queda auditado", async () => {
    await expect(createQuickAdmission(db, actor, { fullName: "  " }, client)).rejects.toThrow();
    const { id, code } = await createQuickAdmission(
      db,
      actor,
      { fullName: "RN de Prueba", sex: "F", gaWeeks: "28", gaDays: "", birthWeight: 1000, sectorId: "UCIN" },
      client,
    );
    const a = await loadAdmission(db, id);
    expect(a?.record).toMatchObject({
      code,
      fullName: "RN de Prueba",
      sector: "UCIN",
      status: "ingreso_incompleto",
    });
    expect(a?.record.values).toEqual({ sex: "F", gaWeeks: 28, birthWeight: 1000 });
    expect(await db.sectorStay.count({ where: { admissionId: id } })).toBe(1);
    expect(
      await db.auditLog.findFirst({ where: { action: "admission.create", entityId: code } }),
    ).not.toBeNull();
  });

  it("guardar una sección: conflicto de versión si otra persona guardó antes", async () => {
    const { id } = await createQuickAdmission(db, actor, { fullName: "RN" }, client);
    const r1 = await saveSection(db, actor, id, "recepcion", { apgar1: 7 }, 0, client);
    expect(r1.version).toBe(1);
    await expect(saveSection(db, actor, id, "recepcion", { apgar1: 8 }, 0, client)).rejects.toBeInstanceOf(
      VersionConflictError,
    );
    const r2 = await saveSection(db, actor, id, "recepcion", { apgar1: 8 }, 1, client);
    expect(r2.version).toBe(2);
  });

  it("una opción discontinuada se conserva si ya estaba, pero no se elige de nuevo (docs/13 D24)", async () => {
    const { id } = await createQuickAdmission(db, actor, { fullName: "RN" }, client);
    const legacy = "Ecografía precoz (< 20 sem)";
    await expect(
      saveSection(db, actor, id, "antropometria", { gaMethod: legacy }, 0, client),
    ).rejects.toBeInstanceOf(ClinicalRuleError);
    // Dato cargado con la versión anterior de la ficha: se sigue guardando tal cual.
    const saved = await saveSection(db, actor, id, "antropometria", { gaMethod: "FUM confiable" }, 0, client);
    await db.recordSection.updateMany({
      where: { admissionId: id, section: "antropometria" },
      data: { data: { gaMethod: legacy } },
    });
    const kept = await saveSection(
      db,
      actor,
      id,
      "antropometria",
      { gaMethod: legacy, gaWeeks: 30 },
      saved.version,
      client,
    );
    expect(kept.version).toBe(saved.version + 1);
    const changed = await saveSection(
      db,
      actor,
      id,
      "antropometria",
      { gaMethod: "Ecografía tardía (≥ 14 sem)", gaWeeks: 30 },
      kept.version,
      client,
    );
    expect(changed.version).toBe(kept.version + 1);
  });

  it("cerrar una rama descarta sus subcampos y lo deja en auditoría", async () => {
    const { id, code } = await createQuickAdmission(db, actor, { fullName: "RN" }, client);
    await saveSection(
      db,
      actor,
      id,
      "recepcion",
      { resuscitation: "Sí", vppi: "Sí", adrenaline: "Sí", adrenalineDoses: 2 },
      0,
      client,
    );
    const r = await saveSection(
      db,
      actor,
      id,
      "recepcion",
      { resuscitation: "No", vppi: "Sí", adrenaline: "Sí", adrenalineDoses: 2 },
      1,
      client,
    );
    expect(r.discarded.map((d) => d.key).sort()).toEqual(["adrenaline", "adrenalineDoses", "vppi"]);
    expect((await loadAdmission(db, id))?.record.values).toEqual({ resuscitation: "No" });
    const audit = await db.auditLog.findFirst({
      where: { action: "record.section_saved", entityId: code },
      orderBy: { id: "desc" },
    });
    expect(JSON.stringify(audit?.diff)).toContain("adrenalineDoses");
  });

  it("una serología del ingreso que deja de ser reactiva poda el seguimiento cargado en hospitalización", async () => {
    const { id } = await createQuickAdmission(db, actor, { fullName: "RN" }, client);
    await saveSection(db, actor, id, "serologias", { chagas: "Reactiva" }, 0, client);
    await saveSection(db, actor, id, "h-vertical", { chagasRn: "Pendiente" }, 0, client);
    const r = await saveSection(db, actor, id, "serologias", { chagas: "No reactiva" }, 1, client);
    expect(r.discarded.map((d) => d.key)).toEqual(["chagasRn"]);
    expect(r.changedSections.sort()).toEqual(["h-vertical", "serologias"]);
  });

  it("rechaza datos fuera de rango u opciones inválidas", async () => {
    const { id } = await createQuickAdmission(db, actor, { fullName: "RN" }, client);
    await expect(saveSection(db, actor, id, "recepcion", { apgar1: 12 }, 0, client)).rejects.toThrow();
    await expect(saveSection(db, actor, id, "recepcion", { hc: "1" }, 0, client)).rejects.toThrow();
  });
});
