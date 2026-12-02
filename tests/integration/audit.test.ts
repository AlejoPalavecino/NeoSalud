import { afterAll, describe, expect, it } from "vitest";
import { verifyAuditChain, writeAudit } from "@/server/audit/audit";
import { hasDb, testPrisma } from "./db";

describe.skipIf(!hasDb)("bitácora de auditoría", () => {
  const prisma = testPrisma();
  afterAll(() => prisma.$disconnect());

  it("encadena cada fila con el hash de la anterior", async () => {
    await prisma.$transaction((tx) => writeAudit(tx, { action: "test.a", diff: { campo: "x" } }));
    await prisma.$transaction((tx) => writeAudit(tx, { action: "test.b", entity: "user", entityId: "1" }));
    const [a, b] = await prisma.auditLog.findMany({ orderBy: { id: "desc" }, take: 2 });
    expect(a?.prevHash).toBe(b?.hash);
    expect(await verifyAuditChain(prisma)).toBeNull();
  });

  it("no permite modificar filas", async () => {
    await expect(prisma.$executeRawUnsafe(`UPDATE "audit_logs" SET action = 'x'`)).rejects.toThrow(
      /solo inserción/,
    );
  });

  it("no permite borrar filas", async () => {
    await expect(prisma.$executeRawUnsafe(`DELETE FROM "audit_logs"`)).rejects.toThrow(/solo inserción/);
  });

  it("no permite vaciar la tabla", async () => {
    await expect(prisma.$executeRawUnsafe(`TRUNCATE "audit_logs"`)).rejects.toThrow(/solo inserción/);
  });

  it("si la transacción se revierte, la auditoría también", async () => {
    const before = await prisma.auditLog.count();
    await expect(
      prisma.$transaction(async (tx) => {
        await writeAudit(tx, { action: "test.revertido" });
        throw new Error("falla del cambio auditado");
      }),
    ).rejects.toThrow();
    expect(await prisma.auditLog.count()).toBe(before);
  });
});
