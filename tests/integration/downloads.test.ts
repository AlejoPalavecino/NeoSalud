import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { Role } from "@/generated/prisma/enums";
import { createQuickAdmission } from "@/server/clinical/census";
import {
  documentDownload,
  indicationsDownload,
  NoIndicationsError,
  summaryDownload,
  SummaryRuleError,
} from "@/server/clinical/downloads";
import { generateAdmissionDocument } from "@/server/clinical/documents";
import { hasDb, resetDb, testPrisma } from "./db";

// Descargas del corte 4 (docs/12 PED-19, PED-20): reglas del resumen sin alta y del Word del ingreso.
// Las rutas suman sesión, permiso y auditoría (tests/e2e/documentos.spec.ts).

const client = { ip: "10.0.0.4", userAgent: "vitest" };

describe.skipIf(!hasDb)("resumen de internación sin alta e ingreso en Word", () => {
  const db = testPrisma();
  let actor: { userId: string; role: Role };
  let admissionId: string;
  let code: string;
  afterAll(() => db.$disconnect());
  beforeEach(async () => {
    await resetDb(db);
    const u = await db.user.create({
      data: {
        username: "planta",
        fullName: "Dra. Planta",
        role: Role.STAFF_NEONATOLOGIST,
        license: "MN 1",
        passwordHash: "x",
      },
    });
    actor = { userId: u.id, role: u.role };
    ({ id: admissionId, code } = await createQuickAdmission(
      db,
      actor,
      { fullName: "RN Resumen", gaWeeks: 34, gaDays: 1, birthWeight: 2100, admitDate: "2026-11-01" },
      client,
    ));
  });

  it("arma el resumen al corte sin cambiar nada y rechaza cortes fuera del rango", async () => {
    const before = await db.admission.findUniqueOrThrow({
      where: { id: admissionId },
      include: { sections: true },
    });
    const d = await summaryDownload(db, code, "2026-11-10", "2026-11-20");
    expect(d!.input.body).toContain("RESUMEN DE INTERNACIÓN · UNIDAD DE NEONATOLOGÍA");
    expect(d!.input.body).toContain(
      "Paciente internado al 10/11/2026. Este resumen no constituye epicrisis ni alta.",
    );
    expect(d!.input.body).toContain("10. DIAGNÓSTICOS AL CORTE");
    expect(d!.input.body).not.toContain("INDICACIONES AL ALTA");
    expect(d!.file).toBe(`${code}-resumen-internacion-2026-11-10`);
    const after = await db.admission.findUniqueOrThrow({
      where: { id: admissionId },
      include: { sections: true },
    });
    expect(after.status).toBe(before.status);
    expect(after.sections).toEqual(before.sections);
    expect(await db.clinicalDocument.count({ where: { admissionId } })).toBe(0);

    for (const cut of ["2026-10-31", "2026-11-21", "10/11/2026"])
      await expect(summaryDownload(db, code, cut, "2026-11-20")).rejects.toThrow(SummaryRuleError);
    expect(await summaryDownload(db, "NEO-0000-000000", "2026-11-10", "2026-11-20")).toBeNull();
  });

  it("solo para internados", async () => {
    await db.admission.update({ where: { id: admissionId }, data: { status: "egresado" } });
    await expect(summaryDownload(db, code, "2026-11-10", "2026-11-20")).rejects.toThrow(
      "solo para pacientes internados",
    );
  });

  it("el borrador del ingreso sale con «borrador» en el nombre y el mismo texto", async () => {
    const doc = await generateAdmissionDocument(db, actor, admissionId, client);
    const d = await documentDownload(db, doc.id);
    expect(d!.file).toBe(`${code}-admission-borrador`);
    expect(d!.input.status).toBe("draft");
    expect(d!.input.body).toBe(doc.body);
    expect(d!.audit).toEqual({ document: doc.id, kind: "admission", status: "draft" });
  });

  it("hoja de indicaciones: sección 6 del ingreso vigente, con su origen, y nada sin esa sección", async () => {
    await expect(indicationsDownload(db, code)).rejects.toThrow(NoIndicationsError);
    const doc = await generateAdmissionDocument(db, actor, admissionId, client);
    const before = await db.clinicalDocument.findMany({ where: { admissionId } });
    const d = await indicationsDownload(db, code);
    const section = doc.body.slice(doc.body.indexOf("6. INDICACIONES"), doc.body.indexOf("\n\n---"));
    expect(d!.input.body).toContain(section);
    expect(d!.input.body).toContain("Tomado del borrador del ingreso, sin validar.");
    expect(d!.input.status).toBe("indications");
    expect(d!.file).toBe(`${code}-indicaciones-borrador`);
    expect(d!.audit).toEqual({ document: doc.id, status: "draft" });
    expect(await db.clinicalDocument.findMany({ where: { admissionId } })).toEqual(before);
    expect(await indicationsDownload(db, "NEO-0000-000000")).toBeNull();

    await db.clinicalDocument.update({
      where: { id: doc.id },
      data: { body: doc.body.replace("6. INDICACIONES", "Indicaciones a mano") },
    });
    await expect(indicationsDownload(db, code)).rejects.toThrow(NoIndicationsError);
  });
});
