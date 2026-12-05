import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Role } from "@/generated/prisma/enums";
import { changeCareLevel, createQuickAdmission, setIsolation, type Actor } from "@/server/clinical/census";
import { loadAdmission } from "@/server/clinical/record";
import { hasDb, resetDb, testPrisma } from "./db";

// Cambio de nivel de cuidados y aislamiento: servicio (fecha, motivo, escalada/descenso, auditoría) y
// Server Action con la sesión simulada (un rol sin «Cargar datos clínicos» no puede cambiarlos).

const session = vi.hoisted(() => ({ current: null as null | { id: string; role: string } }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/server/auth", () => ({
  requireUser: async () => ({
    id: "s",
    mfaVerified: true,
    createdAt: new Date(),
    user: { ...session.current!, username: "x", fullName: "X", mustChangePassword: false },
  }),
  currentClient: async () => ({ ip: "10.0.0.3", userAgent: "vitest" }),
}));

const client = { ip: "10.0.0.2", userAgent: "vitest" };
const NOW = new Date("2026-12-03T15:00:00-03:00");

describe.skipIf(!hasDb)("niveles de cuidado y aislamiento", () => {
  const db = testPrisma();
  let actor: Actor;
  let direccion: Actor;
  afterAll(() => db.$disconnect());
  beforeEach(async () => {
    await resetDb(db);
    await db.$executeRawUnsafe('DELETE FROM "clinical_documents"');
    const mk = (username: string, role: Role) =>
      db.user.create({
        data: { username, fullName: username, role, passwordHash: "x" },
      });
    const u = await mk("planta", Role.STAFF_NEONATOLOGIST);
    const d = await mk("direccion", Role.MANAGEMENT);
    actor = { userId: u.id, role: u.role };
    direccion = { userId: d.id, role: d.role };
    await db.sector.createMany({
      data: [
        { id: "UCI", name: "UCI", rank: 1 },
        { id: "UTI1", name: "UTI 1", rank: 2 },
        { id: "UTI2", name: "UTI 2", rank: 3 },
        { id: "CE", name: "Cuidados especiales", rank: 4 },
      ],
    });
  });

  const admit = () =>
    createQuickAdmission(
      db,
      actor,
      { fullName: "RN Ficticio", sectorId: "UCI", admitDate: "2026-11-20" },
      client,
      NOW,
    );

  it("recorrido: ingreso, descenso y escalada con fecha y motivo; queda en auditoría", async () => {
    const { id, code } = await admit();
    const start = new Date(Date.now() - 1000);
    expect(
      await changeCareLevel(
        db,
        actor,
        id,
        { level: "UTI2", date: "2026-11-25", reason: "Extubado" },
        client,
        NOW,
      ),
    ).toEqual({ kind: "Descenso" });
    expect(
      await changeCareLevel(
        db,
        actor,
        id,
        { level: "UTI1", date: "2026-12-03", reason: "Apneas" },
        client,
        NOW,
      ),
    ).toEqual({ kind: "Escalada" });
    const rec = (await loadAdmission(db, id))!.record;
    expect(rec.sector).toBe("UTI1");
    expect(rec.sectorName).toBe("UTI 1");
    expect(rec.levelHistory).toEqual([
      { date: "2026-11-20", level: "UCI", from: null, reason: "Ingreso" },
      { date: "2026-11-25", level: "UTI2", from: "UCI", reason: "Extubado" },
      { date: "2026-12-03", level: "UTI1", from: "UTI2", reason: "Apneas" },
    ]);
    expect(await db.sectorStay.count({ where: { admissionId: id, endAt: null } })).toBe(1);
    const audit = await db.auditLog.findMany({
      where: { action: "admission.care_level_changed", entityId: code, at: { gte: start } },
      orderBy: { id: "asc" },
    });
    expect(audit.map((a) => a.diff)).toEqual([
      { from: "UCI", to: "UTI2", kind: "Descenso", date: "2026-11-25", reason: "Extubado" },
      { from: "UTI2", to: "UTI1", kind: "Escalada", date: "2026-12-03", reason: "Apneas" },
    ]);
  });

  it("rechaza sin motivo, fecha futura o anterior al último cambio, el mismo nivel y un egresado", async () => {
    const { id } = await admit();
    const change = (level: string, date: string, reason: string) =>
      changeCareLevel(db, actor, id, { level, date, reason }, client, NOW);
    await expect(change("UTI1", "2026-12-01", "  ")).rejects.toThrow(/motivo/);
    await expect(change("UTI1", "2026-12-04", "x")).rejects.toThrow(/futura/);
    await expect(change("UTI1", "2026-11-19", "x")).rejects.toThrow(/anterior/);
    await expect(change("UCI", "2026-12-01", "x")).rejects.toThrow(/ya está/);
    await expect(change("Aislamiento", "2026-12-01", "x")).rejects.toThrow(/inexistente/);
    await db.admission.update({ where: { id }, data: { status: "egresado" } });
    await expect(change("UTI1", "2026-12-01", "x")).rejects.toThrow(/internado/);
    expect(await db.sectorStay.count({ where: { admissionId: id } })).toBe(1);
  });

  it("aislamiento: se indica con tipo, motivo y fecha sin cambiar el nivel, y se suspende", async () => {
    const { id, code } = await admit();
    const start = new Date(Date.now() - 1000);
    await setIsolation(
      db,
      actor,
      id,
      { active: true, types: ["Protector", "Contacto"], reason: "KPC en hisopado", since: "2026-11-28" },
      client,
      NOW,
    );
    let rec = (await loadAdmission(db, id))!.record;
    expect(rec.isolation).toEqual({
      active: true,
      types: ["Contacto", "Protector"],
      reason: "KPC en hisopado",
      since: "2026-11-28",
    });
    expect(rec.sector).toBe("UCI");
    await expect(
      setIsolation(
        db,
        actor,
        id,
        { active: true, types: ["Aéreo" as "Contacto"], since: "2026-11-28" },
        client,
        NOW,
      ),
    ).rejects.toThrow(/Precaución/);
    await expect(
      setIsolation(db, actor, id, { active: true, types: [], since: "2026-11-28" }, client, NOW),
    ).rejects.toThrow(/al menos una precaución/);
    await expect(
      setIsolation(db, actor, id, { active: true, types: ["Gotas"], since: "2026-12-05" }, client, NOW),
    ).rejects.toThrow(/futura/);
    await setIsolation(db, actor, id, { active: false }, client, NOW);
    rec = (await loadAdmission(db, id))!.record;
    expect(rec.isolation).toEqual({ active: false, types: [], reason: null, since: null });
    const actions = await db.auditLog.findMany({
      where: { entityId: code, action: { startsWith: "admission.isolation" }, at: { gte: start } },
      orderBy: { id: "asc" },
    });
    expect(actions.map((a) => a.action)).toEqual(["admission.isolation_set", "admission.isolation_ended"]);
  });

  it("Server Actions: Dirección no puede cambiar el nivel ni el aislamiento; planta sí", async () => {
    const { changeCareLevelAction, setIsolationAction } =
      await import("@/app/(app)/pacientes/[code]/actions");
    const { id, code } = await admit();
    const form = (o: Record<string, string>) => {
      const f = new FormData();
      for (const [k, v] of Object.entries(o)) f.set(k, v);
      return f;
    };
    const levelForm = form({ code, level: "UTI2", date: "2026-11-21", reason: "Estable" });
    const isoForm = form({ code, active: "on", since: "2026-11-21", reason: "" });
    isoForm.append("types", "Gotas");
    isoForm.append("types", "Respiratorio");

    session.current = { id: direccion.userId, role: direccion.role };
    await expect(changeCareLevelAction(undefined, levelForm)).rejects.toThrow(/editClinical/);
    await expect(setIsolationAction(undefined, isoForm)).rejects.toThrow(/editClinical/);
    const untouched = await db.admission.findUniqueOrThrow({ where: { id } });
    expect([untouched.sectorId, untouched.isolationActive]).toEqual(["UCI", false]);
    expect(await db.auditLog.count({ where: { entityId: code, userId: direccion.userId } })).toBe(0);

    session.current = { id: actor.userId, role: actor.role };
    expect(await changeCareLevelAction(undefined, levelForm)).toMatchObject({ done: true });
    expect(await setIsolationAction(undefined, isoForm)).toMatchObject({ done: true });
    expect(
      await changeCareLevelAction(undefined, form({ code, level: "CE", date: "2026-11-22", reason: "" })),
    ).toEqual({ error: "Escribí el motivo del cambio de nivel" });
    const after = await db.admission.findUniqueOrThrow({ where: { id } });
    expect([after.sectorId, after.isolationActive, after.isolationTypes]).toEqual([
      "UTI2",
      true,
      ["Gotas", "Respiratorio"],
    ]);
  });
});
