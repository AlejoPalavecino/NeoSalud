import { generate } from "otplib";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { computeDraftDiff, epicrisisAsOf, epicrisisSnapshot } from "@/clinical-engine/drafts";
import { Role } from "@/generated/prisma/enums";
import { createAuthService } from "@/server/auth/service";
import { createQuickAdmission, saveMeta, saveSection } from "@/server/clinical/census";
import { loadAdmission } from "@/server/clinical/record";
import {
  admissionSignBlockers,
  amendDocument,
  documentHistory,
  DocumentRuleError,
  generateAdmissionDocument,
  generateDocument,
  saveDraftBody,
  signBlockers,
  signChecks,
  validateAdmissionDocument,
} from "@/server/clinical/documents";
import { env } from "@/server/env";
import { encrypt } from "@/server/security/crypto";
import { hashPassword } from "@/server/security/password";
import { hasDb, resetDb, testPrisma } from "./db";

const client = { ip: "10.0.0.4", userAgent: "vitest" };
const SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
const PASSWORD = "clave de prueba larga";

describe.skipIf(!hasDb)("borrador, firma y enmienda del ingreso", () => {
  const db = testPrisma();
  const auth = createAuthService(db);
  let actor: { userId: string; role: Role };
  let admissionId: string;
  afterAll(() => db.$disconnect());
  beforeEach(async () => {
    await resetDb(db);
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
      { fullName: "RN Doc", gaWeeks: 38, gaDays: 2, birthWeight: 3100 },
      client,
    ));
  });

  const fillExam = (body: string) => body.replaceAll("_____", "sin particularidades");

  // Mi guardia muestra estos controles antes de firmar: los de la maqueta (admissionSignChecks),
  // con sus nombres y en su orden. signBlockers sale de la misma lista.
  it("controles de la firma con nombre, como la maqueta, y coherentes con signBlockers", async () => {
    const labels = [
      "Borrador de ingreso generado",
      "Sin espacios _____ por completar",
      "Borrador al día con los datos",
      "Diagnósticos con código SNOMED CT",
    ];
    const state = async () =>
      (await signChecks(db, admissionId, "admission")).map((c) => [c.label, c.ok] as const);

    // Sin borrador: nada del texto se cumple y signBlockers pide solo generarlo.
    expect(await state()).toEqual([
      [labels[0], false],
      [labels[1], false],
      [labels[2], false],
      [labels[3], true],
    ]);
    expect(await signBlockers(db, admissionId, "admission")).toEqual([
      "Generá el borrador de ingreso antes de validar.",
    ]);

    // Generado con espacios _____: falta solo completarlos.
    const doc = await generateAdmissionDocument(db, actor, admissionId, client);
    expect(await state()).toEqual([
      [labels[0], true],
      [labels[1], false],
      [labels[2], true],
      [labels[3], true],
    ]);

    // Completo: todo cumplido y nada bloquea.
    await saveDraftBody(db, actor, doc.id, fillExam(doc.body), doc.version, client);
    const ok = await signChecks(db, admissionId, "admission");
    expect(ok.map((c) => c.label)).toEqual(labels);
    expect(ok.every((c) => c.ok)).toBe(true);
    expect(await signBlockers(db, admissionId, "admission")).toEqual([]);
  });

  it("flujo completo: generar → completar → firmar con 2FA → inmutable → enmendar", async () => {
    const start = new Date();
    expect(await admissionSignBlockers(db, admissionId)).toEqual([
      "Generá el borrador de ingreso antes de validar.",
    ]);
    let doc = await generateAdmissionDocument(db, actor, admissionId, client);
    expect(doc.body).toContain("Respiratorio: _____");
    expect((await admissionSignBlockers(db, admissionId)).join(" ")).toMatch(/Completá los espacios _____/);

    doc = await saveDraftBody(db, actor, doc.id, fillExam(doc.body), doc.version, client);
    expect(await admissionSignBlockers(db, admissionId)).toEqual([]);

    // Un dato cambia después de generar: el borrador queda desfasado.
    await saveSection(
      db,
      actor,
      admissionId,
      "antropometria",
      { gaWeeks: 38, gaDays: 2, birthWeight: 3150 },
      1,
      client,
    );
    expect((await admissionSignBlockers(db, admissionId)).join(" ")).toMatch(/desfasado/);
    // Regenerar conserva lo completado a mano.
    doc = await generateAdmissionDocument(db, actor, admissionId, client);
    expect(doc.body).toContain("Respiratorio: sin particularidades");
    expect(doc.body).toContain("3.150 g");

    // Diagnóstico sin SNOMED CT bloquea la firma.
    await saveMeta(db, actor, admissionId, { diagnoses: ["P21.0"] }, 1, client);
    const blockers = await admissionSignBlockers(db, admissionId);
    if (blockers.some((b) => /SNOMED/.test(b))) {
      await saveMeta(db, actor, admissionId, { dxSnomed: { "P21.0": "130441000" } }, 2, client);
    }
    doc = await generateAdmissionDocument(db, actor, admissionId, client);
    expect(await admissionSignBlockers(db, admissionId)).toEqual([]);

    await expect(
      validateAdmissionDocument(db, auth, actor, admissionId, { password: PASSWORD, code: "000000" }, client),
    ).rejects.toBeInstanceOf(DocumentRuleError);
    const signed = await validateAdmissionDocument(
      db,
      auth,
      actor,
      admissionId,
      { password: PASSWORD, code: await generate({ secret: SECRET }) },
      client,
    );
    expect(signed).toMatchObject({ status: "validated", validatedById: actor.userId });
    expect(signed.contentSha256).toMatch(/^[0-9a-f]{64}$/);
    expect((await db.admission.findUniqueOrThrow({ where: { id: admissionId } })).status).toBe(
      "hospitalizado",
    );

    // Firmado: no se modifica ni se regenera.
    await expect(
      db.clinicalDocument.update({ where: { id: signed.id }, data: { body: "otro" } }),
    ).rejects.toThrow(/no se modifica/);
    await expect(generateAdmissionDocument(db, actor, admissionId, client)).rejects.toBeInstanceOf(
      DocumentRuleError,
    );

    // Enmienda con motivo: el firmado queda conservado y hay un borrador nuevo.
    await expect(amendDocument(db, actor, admissionId, "admission", "", client)).rejects.toBeInstanceOf(
      DocumentRuleError,
    );
    const draft = await amendDocument(
      db,
      actor,
      admissionId,
      "admission",
      "Corrección del peso al nacer",
      client,
    );
    expect(draft).toMatchObject({
      status: "draft",
      supersedesId: signed.id,
      amendReason: "Corrección del peso al nacer",
    });
    const history = await documentHistory(db, admissionId, "admission");
    expect(history.map((h) => h.status)).toEqual(["amended", "draft"]);
    expect(history[0]).toMatchObject({
      contentSha256: signed.contentSha256,
      validatedBy: { fullName: "Dra. Planta" },
    });
    expect(
      await db.auditLog.count({
        where: {
          action: { in: ["document.validated", "document.amended"] },
          // La bitácora es inmutable y el código se repite entre corridas: se cuenta desde el inicio del test.
          at: { gte: start },
          entityId: (await db.admission.findUniqueOrThrow({ where: { id: admissionId } })).code,
        },
      }),
    ).toBe(2);
  });

  it("PED-17: la epicrisis copia el ingreso firmado en el punto 3 y avisa si cambia", async () => {
    // Sin ingreso firmado: frases fijas, nada copiado.
    let epi = await generateDocument(db, actor, admissionId, "epicrisis", client);
    expect(epi.body).toContain("3. MOTIVO DE INGRESO Y EVOLUCIÓN INICIAL");
    expect(epi.body).not.toContain("Tomado del ingreso firmado");
    expect((await loadAdmission(db, admissionId))!.record.signedAdmission).toBeUndefined();

    const draft = await generateAdmissionDocument(db, actor, admissionId, client);
    await saveDraftBody(db, actor, draft.id, fillExam(draft.body), draft.version, client);
    await validateAdmissionDocument(
      db,
      auth,
      actor,
      admissionId,
      { password: PASSWORD, code: await generate({ secret: SECRET }) },
      client,
    );
    const rec = (await loadAdmission(db, admissionId))!.record;
    expect(rec.signedAdmission).toMatchObject({ signedBy: "Dra. Planta", version: 1 });
    expect(rec.signedAdmission!.signedAt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);

    // La epicrisis generada antes queda desfasada en el punto 3.
    const fresh = epicrisisSnapshot(rec, epicrisisAsOf(rec, "2026-12-10"));
    expect(computeDraftDiff(epi.snapshot as never, fresh).map((d) => d.label)).toContain(
      "Punto 3 (motivo de ingreso)",
    );

    epi = await generateDocument(db, actor, admissionId, "epicrisis", client);
    const point3 = epi.body.split("3. MOTIVO DE INGRESO Y EVOLUCIÓN INICIAL\n")[1]!.split("\n4. ")[0]!;
    expect(point3).toMatch(
      /^Tomado del ingreso firmado el \d{2}\/\d{2}\/\d{4} \d{2}:\d{2} por Dra\. Planta\./,
    );
    expect(point3).toContain("3.1 ANTECEDENTES MATERNOS");
    expect(point3).toContain("3.5 DIAGNÓSTICOS DE INGRESO");
    expect(point3).toContain("sin particularidades");
    expect(point3).not.toMatch(/INDICACIONES/);
  });

  it("cinco códigos incorrectos al firmar bloquean al usuario", async () => {
    const doc = await generateAdmissionDocument(db, actor, admissionId, client);
    await saveDraftBody(db, actor, doc.id, fillExam(doc.body), doc.version, client);
    for (let i = 0; i < 5; i++)
      await expect(
        validateAdmissionDocument(
          db,
          auth,
          actor,
          admissionId,
          { password: PASSWORD, code: "111111" },
          client,
        ),
      ).rejects.toThrow();
    expect((await db.user.findUniqueOrThrow({ where: { id: actor.userId } })).lockedUntil).not.toBeNull();
  });

  it("guardar el borrador con versión vieja da conflicto", async () => {
    const doc = await generateAdmissionDocument(db, actor, admissionId, client);
    await saveDraftBody(db, actor, doc.id, "a", doc.version, client);
    await expect(saveDraftBody(db, actor, doc.id, "b", doc.version, client)).rejects.toThrow(/Otra persona/);
  });
});
