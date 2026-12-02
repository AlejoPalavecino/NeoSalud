import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { Role } from "@/generated/prisma/enums";
import {
  financiersByKind,
  getSettings,
  listTemplates,
  saveFinanciers,
  saveSettings,
  saveTemplate,
} from "@/server/config/settings";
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
