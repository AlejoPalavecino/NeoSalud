import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFirstAdmin } from "@/server/admin/bootstrap";
import { verifyDatabase } from "@/server/admin/verify-database";
import { writeAudit } from "@/server/audit/audit";
import { APP_ROLE, applyAppRole, DELETABLE_TABLES } from "@/server/db/app-role";
import { createPrisma } from "@/server/db/client";
import { verifyPassword } from "@/server/security/password";
import { hasDb, resetDb, testPrisma } from "./db";

// Puesta en producción (docs/guia-produccion.md): usuario de base restringido, primer
// administrador y verificación de una base restaurada.

describe.skipIf(!hasDb)("puesta en producción", () => {
  const db = testPrisma();
  beforeEach(() => resetDb(db));
  afterAll(() => db.$disconnect());

  describe("usuario de base de la aplicación", () => {
    const password = randomBytes(24).toString("base64url");
    const owner = new Client({ connectionString: process.env.TEST_DATABASE_URL });
    const url = new URL(process.env.TEST_DATABASE_URL ?? "postgresql://localhost/x");
    url.username = APP_ROLE;
    url.password = password;
    const app = createPrisma(url.toString());

    beforeAll(async () => {
      await owner.connect();
      await applyAppRole(owner, password);
      await applyAppRole(owner, password); // repetible
    });
    afterAll(async () => {
      await app.$disconnect();
      await owner.query(`DROP OWNED BY ${APP_ROLE}`);
      await owner.query(`DROP ROLE ${APP_ROLE}`);
      await owner.end();
    });

    it("lee, escribe y audita", async () => {
      await app.financier.create({ data: { kind: "prueba", name: "Prueba" } });
      await app.$transaction((tx) => writeAudit(tx, { action: "test.rol_app" }));
      expect(await app.financier.count()).toBe(1);
    });

    it.each([
      `UPDATE "audit_logs" SET action = 'x'`,
      `DELETE FROM "audit_logs"`,
      `ALTER TABLE "audit_logs" DISABLE TRIGGER ALL`,
      `DROP TABLE "patients"`,
      `CREATE TABLE "intruso" (id int)`,
      `TRUNCATE "patients" CASCADE`,
      `DELETE FROM "patients"`,
      `DELETE FROM "clinical_documents"`,
      `SELECT * FROM "_prisma_migrations"`,
    ])("no puede: %s", async (sql) => {
      await expect(app.$executeRawUnsafe(sql)).rejects.toThrow(/permission denied|must be owner/);
    });

    it("rechaza una clave débil o con caracteres peligrosos", async () => {
      await expect(applyAppRole(owner, "corta")).rejects.toThrow(/24 caracteres/);
      await expect(applyAppRole(owner, "a".repeat(30) + "'; DROP")).rejects.toThrow(/24 caracteres/);
    });

    it("puede borrar en todas las tablas de las que borra el código", () => {
      const files = (dir: string): string[] =>
        readdirSync(dir).flatMap((n) =>
          statSync(`${dir}/${n}`).isDirectory()
            ? files(`${dir}/${n}`)
            : /(?<!\.test)\.ts$/.test(n)
              ? [`${dir}/${n}`]
              : [],
        );
      const used = new Set(
        files("src/server").flatMap((f) =>
          [...readFileSync(f, "utf8").matchAll(/\.(\w+)\s*\.delete(?:Many)?\(/g)].map((m) => m[1]!),
        ),
      );
      const schema = readFileSync("prisma/schema.prisma", "utf8");
      const table = (model: string) =>
        schema.match(new RegExp(`^model ${model} \\{[\\s\\S]*?@@map\\("(\\w+)"\\)`, "im"))?.[1];
      expect(used.size).toBeGreaterThan(0);
      expect([...used].map(table).sort()).toEqual([...DELETABLE_TABLES].sort());
    });
  });

  it("crea el primer administrador una sola vez, con contraseña temporal y auditoría", async () => {
    const r = await createFirstAdmin(db, "Sistemas", "Persona Ficticia");
    expect(r.user).toMatchObject({ username: "sistemas", role: "IT_ADMIN", mustChangePassword: true });
    expect(r.user.totpSecretEnc).toBeNull();
    expect(await verifyPassword(r.user.passwordHash, r.temporaryPassword)).toBe(true);
    expect(await db.auditLog.count({ where: { action: "admin.bootstrap", entityId: r.user.id } })).toBe(1);
    await expect(createFirstAdmin(db, "otro", "Otra Persona")).rejects.toThrow(/ya tiene usuarios/);
    expect(await db.user.count()).toBe(1);
  });

  it("la verificación detecta una base vacía y aprueba una con contenido", async () => {
    await db.$transaction((tx) => writeAudit(tx, { action: "test.verificacion" }));
    expect((await verifyDatabase(db)).problems).toEqual(["no hay usuarios"]);
    await createFirstAdmin(db, "sistemas", "Persona Ficticia");
    expect(await verifyDatabase(db)).toMatchObject({ users: 1, problems: [] });
  });
});
