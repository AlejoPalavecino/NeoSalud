import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { Role } from "@/generated/prisma/enums";
import { effectiveFrom } from "@/server/access/matrix";
import {
  AdminRuleError,
  createUser,
  resetPassword,
  resetTwoFactor,
  setRolePermission,
  setUserActive,
  updateUser,
} from "@/server/admin/users";
import { createAuthService } from "@/server/auth/service";
import { env } from "@/server/env";
import { encrypt } from "@/server/security/crypto";
import { hashPassword } from "@/server/security/password";
import { hasDb, resetDb, testPrisma } from "./db";

const client = { ip: "10.0.0.3", userAgent: "vitest" };

describe.skipIf(!hasDb)("administración de usuarios y permisos", () => {
  const db = testPrisma();
  const auth = createAuthService(db);
  let jefatura: { userId: string; role: Role };
  afterAll(() => db.$disconnect());
  beforeEach(async () => {
    await resetDb(db);
    const u = await db.user.create({
      data: {
        username: "jefa",
        fullName: "Jefa",
        role: Role.HEAD_OF_SERVICE,
        passwordHash: await hashPassword("una clave larga"),
        totpSecretEnc: encrypt("JBSWY3DPEHPK3PXP", env().NEOSALUD_SECRET_KEY),
      },
    });
    jefatura = { userId: u.id, role: u.role };
  });

  it("alta con contraseña temporal: entra, debe configurar 2FA y cambiarla", async () => {
    const { user, temporaryPassword } = await createUser(
      db,
      jefatura,
      { username: " NUEVA.Med ", fullName: "Dra. Nueva", role: Role.ON_CALL_PHYSICIAN, license: "MN 1" },
      client,
    );
    expect(user.username).toBe("nueva.med");
    expect(user.mustChangePassword).toBe(true);
    const r = await auth.login("nueva.med", temporaryPassword, client);
    expect(r).toMatchObject({ ok: true, next: "enroll" });
    await expect(
      createUser(db, jefatura, { username: "nueva.med", fullName: "Otra", role: Role.NURSING }, client),
    ).rejects.toBeInstanceOf(AdminRuleError);
    expect(
      await db.auditLog.findFirst({ where: { action: "admin.user_created", entityId: user.id } }),
    ).not.toBeNull();
  });

  it("nadie se quita a sí mismo la administración ni se desactiva", async () => {
    await expect(
      updateUser(db, jefatura, jefatura.userId, { fullName: "Jefa", role: Role.NURSING }, client),
    ).rejects.toBeInstanceOf(AdminRuleError);
    await expect(setUserActive(db, jefatura, jefatura.userId, false, client)).rejects.toBeInstanceOf(
      AdminRuleError,
    );
  });

  it("desactivar cierra sus sesiones y le impide entrar", async () => {
    const { user, temporaryPassword } = await createUser(
      db,
      jefatura,
      { username: "enf", fullName: "Enfermera", role: Role.NURSING },
      client,
    );
    const r = await auth.login("enf", temporaryPassword, client);
    if (!r.ok) throw new Error("login");
    await setUserActive(db, jefatura, user.id, false, client);
    expect(await auth.getSession(r.sessionToken)).toBeNull();
    expect(await auth.login("enf", temporaryPassword, client)).toEqual({ ok: false, reason: "invalid" });
  });

  it("reinicio de contraseña y de 2FA", async () => {
    const { user } = await createUser(
      db,
      jefatura,
      { username: "res", fullName: "Residente", role: Role.RESIDENT },
      client,
    );
    await db.user.update({
      where: { id: user.id },
      data: {
        totpSecretEnc: encrypt("JBSWY3DPEHPK3PXP", env().NEOSALUD_SECRET_KEY),
        lockedUntil: new Date(Date.now() + 60_000),
      },
    });
    const pw = await resetPassword(db, jefatura, user.id, client);
    expect(await auth.login("res", pw, client)).toMatchObject({ ok: true, next: "mfa" });
    await resetTwoFactor(db, jefatura, user.id, client);
    expect(await auth.login("res", pw, client)).toMatchObject({ ok: true, next: "enroll" });
  });

  it("permisos por rol: se ajustan, vuelven al valor por defecto y los fijos no se tocan", async () => {
    const start = new Date();
    await setRolePermission(db, jefatura, Role.RESIDENT, "signDocuments", true, client);
    let o = await db.rolePermission.findMany({ where: { role: Role.RESIDENT } });
    expect(effectiveFrom(Role.RESIDENT, o).has("signDocuments")).toBe(true);
    await setRolePermission(db, jefatura, Role.RESIDENT, "signDocuments", false, client);
    o = await db.rolePermission.findMany({ where: { role: Role.RESIDENT } });
    expect(o).toEqual([]); // igual al valor por defecto: no queda fila
    await expect(
      setRolePermission(db, jefatura, Role.HEAD_OF_SERVICE, "manageUsers", false, client),
    ).rejects.toBeInstanceOf(AdminRuleError);
    await expect(
      setRolePermission(db, jefatura, Role.IT_ADMIN, "viewClinical", true, client),
    ).rejects.toBeInstanceOf(AdminRuleError);
    // La bitácora es inmutable y acumula corridas anteriores: se cuenta desde el inicio del test.
    expect(
      await db.auditLog.count({ where: { action: "admin.permission_changed", at: { gte: start } } }),
    ).toBe(2);
  });
});
