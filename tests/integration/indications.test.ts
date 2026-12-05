import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { Role } from "@/generated/prisma/enums";
import { createQuickAdmission, saveMeta } from "@/server/clinical/census";
import { generateAdmissionDocument } from "@/server/clinical/documents";
import { hasDb, resetDb, testPrisma } from "./db";

// Indicaciones del ingreso (docs/11 PED-04): modelo base por nivel + complementos. El servidor solo
// acepta modelos base y complementos activos; el borrador arma «Modelo X + Complemento».

const client = { ip: "10.0.0.9", userAgent: "vitest" };

describe.skipIf(!hasDb)("indicaciones: modelo por nivel y complementos", () => {
  const db = testPrisma();
  let actor: { userId: string; role: Role };
  let admissionId: string;
  afterAll(() => db.$disconnect());
  beforeEach(async () => {
    await resetDb(db);
    await db.sector.createMany({
      data: [
        { id: "UCI", name: "UCI", rank: 1 },
        { id: "CE", name: "Cuidados especiales", rank: 4 },
      ],
    });
    await db.indicationTemplate.createMany({
      data: [
        { id: "tpl-uci", name: "Modelo UCI", text: "Incubadora", kind: "base", levels: ["UCI"] },
        { id: "tpl-basico", name: "Modelo Básico", text: "Cuna", kind: "base", levels: ["CE"] },
        { id: "tpl-resp", name: "Respiratorio", text: "SatO2 90–95 %", requires: "respSupport" },
        { id: "tpl-icter", name: "Ictericia", text: "Bilirrubina" },
        { id: "tpl-viejo", name: "Inactiva", text: "x", kind: "base", levels: ["CE"], active: false },
      ],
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
    ({ id: admissionId } = await createQuickAdmission(
      db,
      actor,
      { fullName: "RN Indicaciones", sectorId: "UCI", gaWeeks: 38, gaDays: 0, birthWeight: 3100 },
      client,
    ));
  });

  it("sin elegir usa el modelo del nivel; elegido Básico + Ictericia queda guardado y auditado", async () => {
    let doc = await generateAdmissionDocument(db, actor, admissionId, client);
    expect(doc.body).toContain("6. INDICACIONES DE INGRESO · Modelo UCI\n1. Incubadora");

    const start = new Date();
    await saveMeta(
      db,
      actor,
      admissionId,
      { indicationProfile: "tpl-basico", indicationAddons: ["tpl-icter", "tpl-icter"] },
      1,
      client,
    );
    doc = await generateAdmissionDocument(db, actor, admissionId, client);
    expect(doc.body).toContain(
      "6. INDICACIONES DE INGRESO · Modelo Básico + Ictericia\n1. Cuna\n2. Bilirrubina",
    );
    const meta = await db.recordSection.findFirstOrThrow({ where: { admissionId, section: "_meta" } });
    expect((meta.data as { indicationAddons: string[] }).indicationAddons).toEqual(["tpl-icter"]);
    const audit = await db.auditLog.findFirstOrThrow({
      where: { action: "record.meta_saved", at: { gte: start } },
    });
    expect(audit.diff).toMatchObject({
      indicationProfile: { from: null, to: "tpl-basico" },
      indicationAddons: { to: ["tpl-icter"] },
    });
  });

  it("Respiratorio sin soporte respiratorio no entra en el borrador", async () => {
    await saveMeta(db, actor, admissionId, { indicationAddons: ["tpl-resp"] }, 1, client);
    const doc = await generateAdmissionDocument(db, actor, admissionId, client);
    expect(doc.body).toContain("6. INDICACIONES DE INGRESO · Modelo UCI\n1. Incubadora\n");
    expect(doc.body).not.toContain("SatO2 90–95 %");
  });

  it("rechaza un complemento como modelo, un modelo como complemento y plantillas inactivas", async () => {
    await expect(
      saveMeta(db, actor, admissionId, { indicationProfile: "tpl-icter" }, 1, client),
    ).rejects.toThrow(/Modelo de indicaciones inexistente/);
    await expect(
      saveMeta(db, actor, admissionId, { indicationAddons: ["tpl-uci"] }, 1, client),
    ).rejects.toThrow(/Complemento de indicaciones inexistente/);
    await expect(
      saveMeta(db, actor, admissionId, { indicationProfile: "tpl-viejo" }, 1, client),
    ).rejects.toThrow(/inexistente/);
    // Nada se guardó: la ficha sigue en la versión del ingreso rápido.
    const meta = await db.recordSection.findFirstOrThrow({ where: { admissionId, section: "_meta" } });
    expect(meta.version).toBe(1);
  });
});
