import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { Role } from "@/generated/prisma/enums";
import {
  financiersByKind,
  getSettings,
  listTemplates,
  removeBedPeriod,
  saveFinanciers,
  saveServiceBeds,
  saveSettings,
  saveTemplate,
} from "@/server/config/settings";
import { loadIndicatorModel } from "@/server/stats/dashboard";
import { hasDb, resetDb, testPrisma } from "./db";

const client = { ip: null, userAgent: "vitest" };
const actor = { userId: "00000000-0000-0000-0000-000000000001", role: Role.HEAD_OF_SERVICE };

describe.skipIf(!hasDb)("configuración del servicio", () => {
  const db = testPrisma();
  afterAll(() => db.$disconnect());
  beforeEach(() => resetDb(db));

  it("la incidencia del Kaiser tiene que ser una de la calculadora oficial", async () => {
    await saveSettings(
      db,
      actor,
      { name: "Neo Hospital", kaiserVersion: "2024", eosIncidence: "0.27" },
      client,
    );
    expect(await getSettings(db)).toMatchObject({ name: "Neo Hospital", eosIncidence: 0.27 });
    await expect(
      saveSettings(db, actor, { name: "Neo Hospital", kaiserVersion: "2024", eosIncidence: "0.33" }, client),
    ).rejects.toThrow();
    // 0,27 no existe en la versión 2017.
    await expect(
      saveSettings(db, actor, { name: "Neo Hospital", kaiserVersion: "2017", eosIncidence: "0.27" }, client),
    ).rejects.toThrow();
    await saveSettings(db, actor, { name: "Neo Hospital", kaiserVersion: "2024", eosIncidence: "" }, client);
    expect((await getSettings(db)).eosIncidence).toBeNull();
  });

  it("camas operativas: cada cantidad rige desde su fecha y la última es la vigente", async () => {
    const NOW = new Date("2026-12-04T15:00:00Z");
    const base = (await getSettings(db)).serviceBeds;
    const save = (beds: string, from: string) => saveServiceBeds(db, actor, { beds, from }, client, NOW);
    await save("10", "2026-11-10");
    await save("0", "2026-08-01");
    await save("9", "2026-11-10"); // La misma fecha se corrige.
    expect((await getSettings(db)).beds).toEqual([
      { from: null, beds: base },
      { from: "2026-08-01", beds: 0 },
      { from: "2026-11-10", beds: 9 },
    ]);
    expect((await getSettings(db)).serviceBeds).toBe(9);
    // Vacío no es cero camas, y una fecha futura no rige todavía.
    for (const [beds, from] of [
      ["", "2026-11-10"],
      ["-1", "2026-11-10"],
      ["2.5", "2026-11-10"],
      ["81", "2026-11-10"],
      ["10", ""],
      ["10", "2026-12-05"],
    ] as const)
      await expect(save(beds, from)).rejects.toThrow();

    const model = await loadIndicatorModel(db, (await getSettings(db)).beds, "2026-12-04");
    const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;
    expect(["2026-07-31", "2026-08-01", "2026-11-09", "2026-11-10"].map((d) => model.bedsOn(day(d)))).toEqual(
      [base, 0, 0, 9],
    );

    await removeBedPeriod(db, actor, "2026-11-10", client);
    expect((await getSettings(db)).serviceBeds).toBe(0);
    const log = await db.auditLog.findMany({
      where: { entityId: "camas" },
      orderBy: { id: "desc" },
      take: 2,
    });
    expect(log.map((l) => [l.action, l.diff])).toEqual([
      ["config.service_beds_removed", { startsOn: "2026-11-10", beds: 9 }],
      ["config.service_beds_saved", { startsOn: "2026-11-10", from: 10, to: 9 }],
    ]);
  });

  it("financiadores: los que salen de la lista quedan inactivos (no se borran)", async () => {
    await saveFinanciers(db, actor, "Obra social", "IOMA\nPAMI\n\nIOMA", client);
    await saveFinanciers(db, actor, "Obra social", "PAMI\nOSDE", client);
    expect((await financiersByKind(db))["Obra social"]).toEqual(["PAMI", "OSDE"]);
    expect(await db.financier.count({ where: { name: "IOMA", active: false } })).toBe(1);
    await expect(saveFinanciers(db, actor, "Otra", "X", client)).rejects.toThrow();
  });

  it("plantillas: alta, edición y desactivación", async () => {
    const id = await saveTemplate(
      db,
      actor,
      { name: "Prematuro", text: "Incubadora\nMonitoreo", active: true },
      client,
    );
    await saveTemplate(db, actor, { id, name: "Prematuro < 32", text: "Incubadora", active: false }, client);
    expect(await listTemplates(db, true)).toEqual([]);
    expect((await listTemplates(db))[0]).toMatchObject({ id, name: "Prematuro < 32", active: false });
    await expect(saveTemplate(db, actor, { name: "X", text: "", active: true }, client)).rejects.toThrow();
  });
});
