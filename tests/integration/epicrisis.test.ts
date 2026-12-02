import { generate } from "otplib";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { Role } from "@/generated/prisma/enums";
import { createAuthService } from "@/server/auth/service";
import { createQuickAdmission, saveSection } from "@/server/clinical/census";
import {
  amendDocument,
  DocumentRuleError,
  generateDocument,
  saveDraftBody,
  signBlockers,
  validateDocument,
} from "@/server/clinical/documents";
import { loadAdmission } from "@/server/clinical/record";
import { env } from "@/server/env";
import { encrypt } from "@/server/security/crypto";
import { hashPassword } from "@/server/security/password";
import { hasDb, resetDb, testPrisma } from "./db";

const client = { ip: "10.0.0.6", userAgent: "vitest" };
const SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
const PASSWORD = "clave de prueba larga";
const TODAY = "2026-12-02";

describe.skipIf(!hasDb)("epicrisis y cierre de la internación", () => {
  const db = testPrisma();
  const auth = createAuthService(db);
  let actor: { userId: string; role: Role };
  let admissionId: string;
  afterAll(() => db.$disconnect());
  beforeEach(async () => {
    await resetDb(db);
    await db.sector.create({ data: { id: "ucin", name: "UCIN", capacity: 4, sortOrder: 0 } });
    const u = await db.user.create({
      data: {
        username: "planta",
        fullName: "Dra. Planta",
        role: Role.STAFF_NEONATOLOGIST,
        license: "MN 1",
        passwordHash: await hashPassword(PASSWORD),
        totpSecretEnc: encrypt(SECRET, env().NEOSALUD_SECRET_KEY),
      },
    });
    actor = { userId: u.id, role: u.role };
    ({ id: admissionId } = await createQuickAdmission(
      db,
      actor,
      {
        fullName: "RN Epicrisis",
        birthDate: "2026-11-01",
        admitDate: "2026-11-01",
        sectorId: "ucin",
        gaWeeks: 34,
        birthWeight: 2100,
      },
      client,
    ));
  });

  const egreso = (data: Record<string, unknown>, version: number) =>
    saveSection(db, actor, admissionId, "d-egreso", data, version, client);
  const sign = async () =>
    validateDocument(
      db,
      auth,
      actor,
      admissionId,
      "epicrisis",
      { password: PASSWORD, code: await generate({ secret: SECRET }) },
      client,
      TODAY,
    );
  const fill = (body: string) => body.replaceAll("_____", "sin particularidades");

  it("generar → faltantes → fecha → desfasaje → firmar: Egresado, fecha y cuna libre → enmienda", async () => {
    expect(await signBlockers(db, admissionId, "epicrisis", TODAY)).toEqual([
      "Generá la epicrisis antes de validar.",
    ]);
    let doc = await generateDocument(db, actor, admissionId, "epicrisis", client, TODAY);
    expect((await signBlockers(db, admissionId, "epicrisis", TODAY)).join(" ")).toMatch(
      /Falta fecha de egreso y condición al egreso/,
    );

    // Fecha futura o anterior al ingreso: bloquean.
    await egreso({ date: "2026-12-10", condition: "Alta a domicilio" }, 0);
    expect((await signBlockers(db, admissionId, "epicrisis", TODAY)).join(" ")).toMatch(/posterior a hoy/);
    await egreso({ date: "2026-10-30", condition: "Alta a domicilio" }, 1);
    expect((await signBlockers(db, admissionId, "epicrisis", TODAY)).join(" ")).toMatch(
      /anterior al ingreso/,
    );

    // Fecha válida: la epicrisis se calculó a hoy y quedó desfasada (los días cambian).
    await egreso({ date: "2026-11-25", condition: "Alta a domicilio" }, 2);
    expect((await signBlockers(db, admissionId, "epicrisis", TODAY)).join(" ")).toMatch(/desfasado/);
    doc = await generateDocument(db, actor, admissionId, "epicrisis", client, TODAY);
    await saveDraftBody(db, actor, doc.id, fill(doc.body), doc.version, client);
    expect(await signBlockers(db, admissionId, "epicrisis", TODAY)).toEqual([]);

    await expect(
      validateDocument(
        db,
        auth,
        actor,
        admissionId,
        "epicrisis",
        { password: PASSWORD, code: "000000" },
        client,
        TODAY,
      ),
    ).rejects.toBeInstanceOf(DocumentRuleError);
    const signed = await sign();
    expect(signed.status).toBe("validated");
    const a = await db.admission.findUniqueOrThrow({ where: { id: admissionId } });
    expect(a.status).toBe("egresado");
    expect(a.dischargeDate?.toISOString().slice(0, 10)).toBe("2026-11-25");
    const stays = await db.sectorStay.findMany({ where: { admissionId } });
    expect(stays.every((s) => s.endAt !== null)).toBe(true);
    // El registro clínico ya se calcula al egreso.
    expect((await loadAdmission(db, admissionId))!.record.dischargeDate).toBe("2026-11-25");

    // Firmada: no se regenera; se enmienda y el estado del paciente se conserva.
    await expect(generateDocument(db, actor, admissionId, "epicrisis", client, TODAY)).rejects.toBeInstanceOf(
      DocumentRuleError,
    );
    const draft = await amendDocument(
      db,
      actor,
      admissionId,
      "epicrisis",
      "Corrección del peso al egreso",
      client,
    );
    expect(draft).toMatchObject({ status: "draft", supersedesId: signed.id });
    expect((await db.admission.findUniqueOrThrow({ where: { id: admissionId } })).status).toBe("egresado");
  });

  it("fallecido: la firma deja la internación como Fallecido", async () => {
    await egreso({ date: "2026-11-20", condition: "Fallecido" }, 0);
    const doc = await generateDocument(db, actor, admissionId, "epicrisis", client, TODAY);
    await saveDraftBody(db, actor, doc.id, fill(doc.body), doc.version, client);
    await sign();
    expect((await db.admission.findUniqueOrThrow({ where: { id: admissionId } })).status).toBe("fallecido");
  });
});
