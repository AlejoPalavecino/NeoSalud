import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Role } from "@/generated/prisma/enums";
import { saveSection } from "@/server/clinical/census";
import { loadAdmission } from "@/server/clinical/record";
import {
  admitFromReception,
  createReception,
  listReceptions,
  listReceptionsWithStatus,
  saveStatus28,
} from "@/server/receptions/service";
import { hasDb, resetDb, testPrisma } from "./db";

// Recepciones (docs/11 PED-05): libro de nacimientos validado y podado como la ficha; «Internar» crea la
// internación con esos datos «tomados de Recepciones», que no se vuelven a cargar ni se editan.
// Datos ficticios.

const session = vi.hoisted(() => ({ current: null as null | { id: string; role: string } }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));
vi.mock("@/server/auth", () => ({
  requireUser: async () => ({
    id: "s",
    mfaVerified: true,
    createdAt: new Date(),
    user: { ...session.current!, username: "x", fullName: "X", mustChangePassword: false },
  }),
  currentClient: async () => ({ ip: "10.0.0.3", userAgent: "vitest" }),
}));

const client = { ip: "10.0.0.9", userAgent: "vitest" };
const NOW = new Date("2026-12-04T15:00:00Z");

describe.skipIf(!hasDb)("recepciones", () => {
  const db = testPrisma();
  let actor: { userId: string; role: Role };
  afterAll(() => db.$disconnect());
  beforeEach(async () => {
    await resetDb(db);
    await db.sector.createMany({
      data: [
        { id: "UCI", name: "UCI", rank: 1 },
        { id: "UTI1", name: "UTI 1", rank: 2 },
      ],
    });
    const u = await db.user.create({
      data: {
        username: "guardia",
        fullName: "Dra. Guardia",
        role: Role.STAFF_NEONATOLOGIST,
        passwordHash: "x",
      },
    });
    actor = { userId: u.id, role: u.role };
  });

  const base = {
    birthDate: "2026-12-03",
    birthTime: "03:40",
    destination: "Neonatología" as const,
    levelId: "UTI1",
    receivedBy: "Dra. Guardia",
    source: "foto" as const,
    values: {
      motherName: "Madre Ficticia",
      motherDni: "30111222",
      sex: "M",
      gaWeeks: "33",
      gaDays: 4,
      birthWeight: 1980,
      deliveryType: "Cesárea de urgencia",
      apgar1: 6,
      apgar5: 8,
      resuscitation: "Sí",
      vppi: "Sí",
      drCpap: "Sí",
      maxO2Delivery: 40,
    },
  };

  it("estado a los 28 días: se responde solo lo que la aplicación no sabe, y se audita", async () => {
    const born = { ...base, birthDate: "2026-10-01", source: "formulario" as const };
    const home = await createReception(
      db,
      actor,
      { ...born, destination: "Internación conjunta" },
      client,
      NOW,
    );
    const find = async (code: string) =>
      (await listReceptionsWithStatus(db, "2026-12-04")).find((r) => r.code === code)!;
    expect((await find(home.code)).at28).toEqual({ state: "unknown", derived: false });

    // Fallecido exige una fecha entre el nacimiento y hoy.
    for (const deathDate of ["", "2026-09-30", "2026-12-05"])
      await expect(
        saveStatus28(db, actor, home.id, { state: "Fallecido", deathDate }, client, NOW),
      ).rejects.toThrow(/fecha del fallecimiento/);
    await saveStatus28(db, actor, home.id, { state: "Fallecido", deathDate: "2026-10-04" }, client, NOW);
    expect((await find(home.code)).at28).toEqual({ state: "dead", age: 3, derived: false });
    // «Vivo» descarta la fecha; vacío vuelve a «Sin responder».
    await saveStatus28(db, actor, home.id, { state: "Vivo", deathDate: "2026-10-04" }, client, NOW);
    expect(await find(home.code)).toMatchObject({ status28: "Vivo", deathDate: null });
    await saveStatus28(db, actor, home.id, { state: "", deathDate: "" }, client, NOW);
    expect((await find(home.code)).at28.state).toBe("unknown");
    const log = await db.auditLog.findMany({
      where: { action: "reception.status28", entityId: home.code },
      orderBy: { id: "desc" },
      take: 3,
    });
    expect(log[2]!.diff).toEqual({
      from: { state: null, deathDate: null },
      to: { state: "Fallecido", deathDate: "2026-10-04" },
    });

    // Todavía no cumplió 28 días: «Vivo» no se puede adelantar.
    const recent = await createReception(
      db,
      actor,
      { ...base, destination: "Internación conjunta" },
      client,
      NOW,
    );
    await expect(
      saveStatus28(db, actor, recent.id, { state: "Vivo", deathDate: "" }, client, NOW),
    ).rejects.toThrow(/los cumple el 31\/12\/2026/);

    // Lo que sale de la internación o del destino no se responde a mano (dato único).
    const neo = await createReception(db, actor, born, client, NOW);
    await admitFromReception(db, actor, neo.id, client, NOW);
    const room = await createReception(
      db,
      actor,
      { ...born, destination: "Fallecido en sala de partos" },
      client,
      NOW,
    );
    expect((await find(neo.code)).at28).toEqual({ state: "alive", derived: true });
    expect((await find(room.code)).at28).toEqual({ state: "dead", age: 0, derived: true });
    for (const r of [neo, room])
      await expect(
        saveStatus28(db, actor, r.id, { state: "Vivo", deathDate: "" }, client, NOW),
      ).rejects.toThrow(/ya sabe/);
  });

  it("fotos: guarda el origen y la cantidad de hojas, nunca la imagen", async () => {
    await expect(createReception(db, actor, { ...base, photoPages: 2 }, client, NOW)).rejects.toThrow(
      /de dónde son las fotos/,
    );
    await expect(
      createReception(db, actor, { ...base, photoPages: 3, photoOrigin: "Libro de partos" }, client, NOW),
    ).rejects.toThrow();
    await createReception(db, actor, { ...base, photoPages: 2, photoOrigin: "Libro de partos" }, client, NOW);
    // Sin foto, el origen no se guarda.
    await createReception(
      db,
      actor,
      { ...base, source: "formulario", photoPages: 2, photoOrigin: "Libro de partos" },
      client,
      NOW,
    );
    const list = await listReceptions(db);
    expect(list.map((r) => [r.source, r.photoOrigin, r.photoPages]).sort()).toEqual([
      ["formulario", null, null],
      ["foto", "Libro de partos", 2],
    ]);
  });

  it("guarda con código REC-AAAA-NNNN, valida con el esquema, poda ramas cerradas y audita", async () => {
    const r1 = await createReception(db, actor, base, client, NOW);
    expect(r1.code).toBe("REC-2026-0001");
    const r2 = await createReception(
      db,
      actor,
      {
        birthDate: "2026-12-04",
        destination: "Internación conjunta",
        levelId: "UCI",
        values: { resuscitation: "No", adrenaline: "Sí", adrenalineDoses: 2, apgar1: "" },
      },
      client,
      NOW,
    );
    expect(r2.code).toBe("REC-2026-0002");
    expect(r2.discarded).toEqual(expect.arrayContaining([expect.stringMatching(/drenalina/)]));
    const list = await listReceptions(db);
    expect(list.map((r) => r.code)).toEqual(["REC-2026-0002", "REC-2026-0001"]);
    // Sin reanimación, la adrenalina y sus dosis no quedan; lo vacío no se inventa; sin nivel fuera de Neo.
    expect(list[0]!.values).toEqual({ resuscitation: "No" });
    expect(list[0]!.levelId).toBeNull();
    expect(list[1]!.values.gaWeeks).toBe(33);
    expect(list[1]!.source).toBe("foto");
    const audit = await db.auditLog.findFirstOrThrow({
      where: { action: "reception.create", entityId: "REC-2026-0002" },
      // La bitácora no se vacía entre tests y los códigos se repiten: la de este test es la última.
      orderBy: { id: "desc" },
    });
    expect(audit.diff).toMatchObject({
      destination: "Internación conjunta",
      discarded: [{ key: "adrenaline" }, { key: "adrenalineDoses" }],
    });
  });

  it("rechaza sin fecha, sin destino, fecha futura, opciones fuera del esquema y campos ajenos", async () => {
    await expect(createReception(db, actor, { ...base, birthDate: "" }, client, NOW)).rejects.toThrow(
      /fecha de nacimiento es obligatoria/,
    );
    await expect(
      createReception(db, actor, { ...base, destination: "" as never }, client, NOW),
    ).rejects.toThrow(/destino/);
    await expect(
      createReception(db, actor, { ...base, birthDate: "2026-12-05" }, client, NOW),
    ).rejects.toThrow(/futura/);
    await expect(
      createReception(db, actor, { ...base, values: { apgar1: 11 } }, client, NOW),
    ).rejects.toThrow();
    await expect(
      createReception(db, actor, { ...base, values: { diagnoses: "x" } }, client, NOW),
    ).rejects.toThrow(/ajeno/);
    expect(await db.reception.count()).toBe(0);
  });

  it("«Internar» crea la internación con los datos tomados, una sola vez, y la ficha no los deja editar", async () => {
    const { id } = await createReception(db, actor, base, client, NOW);
    const adm = await admitFromReception(db, actor, id, client, NOW);
    expect(adm.code).toMatch(/^NEO-2026-\d{6}$/);
    await expect(admitFromReception(db, actor, id, client, NOW)).rejects.toThrow(/ya está internada/);

    const loaded = await loadAdmission(db, adm.id);
    const r = loaded!.record.values;
    expect(loaded!.raw.patient.fullName).toBe("RN de Madre Ficticia");
    expect(loaded!.raw.sectorId).toBe("UTI1");
    expect(r).toMatchObject({
      birthDate: "2026-12-03",
      birthTime: "03:40",
      admitDate: "2026-12-03",
      motherDni: "30111222",
      gaWeeks: 33,
      birthWeight: 1980,
      apgar5: 8,
      drCpap: "Sí",
      origin: "Intramuros",
      originSector: "Sala de partos",
    });
    const meta = await db.recordSection.findFirstOrThrow({
      where: { admissionId: adm.id, section: "_meta" },
    });
    const from = (meta.data as { fromReception: { code: string; keys: string[] } }).fromReception;
    expect(from.code).toBe("REC-2026-0001");
    expect(from.keys).toEqual(
      expect.arrayContaining(["birthDate", "birthTime", "gaWeeks", "apgar1", "maxO2Delivery"]),
    );
    expect(from.keys).not.toContain("apgar10"); // vacío en la recepción: se carga en la ficha
    const rec = await db.reception.findUniqueOrThrow({ where: { id } });
    expect(rec.admissionId).toBe(adm.id);
    const audit = await db.auditLog.findFirstOrThrow({
      where: { action: "admission.from_reception" },
      orderBy: { id: "desc" },
    });
    expect(audit).toMatchObject({ entityId: adm.code, diff: { reception: "REC-2026-0001" } });

    // Lo tomado no se edita en la ficha; lo demás sí.
    const sec = await db.recordSection.findFirstOrThrow({
      where: { admissionId: adm.id, section: "recepcion" },
    });
    await expect(
      saveSection(
        db,
        actor,
        adm.id,
        "recepcion",
        { ...(sec.data as object), apgar5: 9 },
        sec.version,
        client,
      ),
    ).rejects.toThrow(/Apgar 5 min.*Recepciones \(REC-2026-0001\)/);
    const ok = await saveSection(
      db,
      actor,
      adm.id,
      "recepcion",
      { ...(sec.data as object), apgar10: 9 },
      sec.version,
      client,
    );
    expect(ok.version).toBe(sec.version + 1);
  });

  it("solo se interna lo que va a Neonatología", async () => {
    const { id } = await createReception(
      db,
      actor,
      { ...base, destination: "Internación conjunta" },
      client,
      NOW,
    );
    await expect(admitFromReception(db, actor, id, client, NOW)).rejects.toThrow(/Solo se interna/);
    expect(await db.admission.count()).toBe(0);
  });
  it("Server Actions: Dirección no da altas ni interna; planta sí y «Internar» abre la ficha", async () => {
    const { createReceptionAction, admitFromReceptionAction } =
      await import("@/app/(app)/recepciones/actions");
    const d = await db.user.create({
      data: { username: "direccion", fullName: "Dirección", role: Role.MANAGEMENT, passwordHash: "x" },
    });
    const payload = new FormData();
    payload.set("payload", JSON.stringify({ ...base, birthDate: "2026-11-20" }));

    session.current = { id: d.id, role: d.role };
    await expect(createReceptionAction(undefined, payload)).rejects.toThrow(/createPatient/);
    expect(await db.reception.count()).toBe(0);

    session.current = { id: actor.userId, role: actor.role };
    const r = await createReceptionAction(undefined, payload);
    expect(r).toMatchObject({ created: { code: "REC-2026-0001" } });
    const rec = await db.reception.findFirstOrThrow();
    const admit = new FormData();
    admit.set("id", rec.id);

    session.current = { id: d.id, role: d.role };
    await expect(admitFromReceptionAction(undefined, admit)).rejects.toThrow(/createPatient/);
    session.current = { id: actor.userId, role: actor.role };
    await expect(admitFromReceptionAction(undefined, admit)).rejects.toThrow(
      /REDIRECT \/pacientes\/NEO-2026-\d{6}\/ingreso/,
    );
    expect(await admitFromReceptionAction(undefined, admit)).toEqual({
      error: "La recepción REC-2026-0001 ya está internada",
    });
  });
});
