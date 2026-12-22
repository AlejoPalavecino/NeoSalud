import { generate } from "otplib";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { Role } from "@/generated/prisma/enums";
import { createAuthService, type CurrentSession } from "@/server/auth/service";
import { LOGIN_POLICY } from "@/server/auth/policy";
import { env } from "@/server/env";
import { encrypt, sha256 } from "@/server/security/crypto";
import { hashPassword } from "@/server/security/password";
import { hasDb, resetDb, testPrisma } from "./db";

const PASSWORD = "clave-de-prueba-larga";
const SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
const client = { ip: "10.0.0.1", userAgent: "vitest" };

describe.skipIf(!hasDb)("autenticación", () => {
  const db = testPrisma();
  const auth = createAuthService(db);
  afterAll(() => db.$disconnect());
  beforeEach(() => resetDb(db));

  async function createUser(opts: { username?: string; with2fa?: boolean; mustChange?: boolean } = {}) {
    return db.user.create({
      data: {
        username: opts.username ?? "medica",
        fullName: "Médica de prueba",
        role: Role.STAFF_NEONATOLOGIST,
        passwordHash: await hashPassword(PASSWORD),
        mustChangePassword: opts.mustChange ?? false,
        totpSecretEnc: opts.with2fa === false ? null : encrypt(SECRET, env().NEOSALUD_SECRET_KEY),
      },
    });
  }

  async function sessionFor(token: string): Promise<CurrentSession> {
    const s = await auth.getSession(token);
    if (!s) throw new Error("sin sesión");
    return s;
  }

  it("la contraseña correcta abre una sesión pendiente de 2FA", async () => {
    await createUser();
    const r = await auth.login("  MEDICA ", PASSWORD, client);
    expect(r).toMatchObject({ ok: true, next: "mfa" });
    if (!r.ok) return;
    const s = await sessionFor(r.sessionToken);
    expect(s.mfaVerified).toBe(false);
    // La base guarda el hash del token, nunca el token.
    expect(await db.session.findUnique({ where: { id: r.sessionToken } })).toBeNull();
    expect(await db.session.findUnique({ where: { id: sha256(r.sessionToken) } })).not.toBeNull();
  });

  it("usuario inexistente y contraseña incorrecta dan el mismo error", async () => {
    await createUser();
    expect(await auth.login("nadie", PASSWORD, client)).toEqual({ ok: false, reason: "invalid" });
    expect(await auth.login("medica", "otra", client)).toEqual({ ok: false, reason: "invalid" });
    expect(await db.loginAttempt.count({ where: { success: false } })).toBe(2);
  });

  it("bloquea al usuario tras varios fallos, aunque después ponga la contraseña correcta", async () => {
    const u = await createUser();
    for (let i = 0; i < LOGIN_POLICY.maxUserFailures; i++) await auth.login("medica", "mal", client);
    expect(await auth.login("medica", PASSWORD, client)).toEqual({ ok: false, reason: "locked" });
    const locked = await db.auditLog.findFirst({ where: { action: "auth.locked", entityId: u.id } });
    expect(locked).not.toBeNull();
  });

  it("bloquea una IP con demasiados fallos", async () => {
    await createUser();
    await db.loginAttempt.createMany({
      data: Array.from({ length: LOGIN_POLICY.maxIpFailures }, (_, i) => ({
        username: `x${i}`,
        ip: "10.9.9.9",
        success: false,
      })),
    });
    expect(await auth.login("medica", PASSWORD, { ip: "10.9.9.9" })).toEqual({
      ok: false,
      reason: "ip_blocked",
    });
    expect(await auth.login("medica", PASSWORD, client)).toMatchObject({ ok: true });
  });

  it("el código 2FA correcto completa el login y registra el dispositivo nuevo", async () => {
    await createUser();
    const r = await auth.login("medica", PASSWORD, client);
    if (!r.ok) throw new Error("login");
    const s = await sessionFor(r.sessionToken);
    expect(await auth.verifySecondFactor(s, "000000", null, client)).toEqual({ ok: false });
    const ok = await auth.verifySecondFactor(s, await generate({ secret: SECRET }), null, client);
    expect(ok).toMatchObject({ ok: true, newDevice: true });
    expect((await sessionFor(r.sessionToken)).mfaVerified).toBe(true);
    if (!ok.ok) return;

    // Segundo login desde el mismo dispositivo: no es nuevo.
    const r2 = await auth.login("medica", PASSWORD, client);
    if (!r2.ok) throw new Error("login");
    const ok2 = await auth.verifySecondFactor(
      await sessionFor(r2.sessionToken),
      await generate({ secret: SECRET }),
      ok.deviceToken,
      client,
    );
    expect(ok2).toMatchObject({ ok: true, newDevice: false });
  });

  it("primer ingreso: alta de 2FA con códigos de recuperación de un solo uso", async () => {
    await createUser({ with2fa: false, mustChange: true });
    const r = await auth.login("medica", PASSWORD, client);
    expect(r).toMatchObject({ ok: true, next: "enroll" });
    if (!r.ok) return;
    const s = await sessionFor(r.sessionToken);
    const { secret, qrSvg } = await auth.startTotpEnrollment(s);
    expect(qrSvg).toContain("<svg");
    // Recargar la página no cambia el secreto.
    expect((await auth.startTotpEnrollment(s)).secret).toBe(secret);
    expect(await auth.confirmTotpEnrollment(s, "123456", null, client)).toEqual({ ok: false });
    const done = await auth.confirmTotpEnrollment(s, await generate({ secret }), null, client);
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    expect(done.recoveryCodes).toHaveLength(LOGIN_POLICY.recoveryCodes);

    // Un código de recuperación sirve una sola vez.
    const code = done.recoveryCodes[0]!;
    const r2 = await auth.login("medica", PASSWORD, client);
    if (!r2.ok) throw new Error("login");
    expect(
      await auth.verifySecondFactor(await sessionFor(r2.sessionToken), code, null, client),
    ).toMatchObject({
      ok: true,
    });
    const r3 = await auth.login("medica", PASSWORD, client);
    if (!r3.ok) throw new Error("login");
    expect(await auth.verifySecondFactor(await sessionFor(r3.sessionToken), code, null, client)).toEqual({
      ok: false,
    });
  });

  it("la sesión vence por inactividad", async () => {
    await createUser();
    const r = await auth.login("medica", PASSWORD, client);
    if (!r.ok) throw new Error("login");
    await db.session.update({
      where: { id: sha256(r.sessionToken) },
      data: { lastSeenAt: new Date(Date.now() - (env().SESSION_IDLE_MINUTES + 1) * 60_000) },
    });
    expect(await auth.getSession(r.sessionToken)).toBeNull();
    expect(await db.session.count()).toBe(0);
  });

  it("la sesión vence a las horas máximas aunque haya actividad", async () => {
    await createUser();
    const r = await auth.login("medica", PASSWORD, client);
    if (!r.ok) throw new Error("login");
    await db.session.update({ where: { id: sha256(r.sessionToken) }, data: { expiresAt: new Date() } });
    expect(await auth.getSession(r.sessionToken)).toBeNull();
  });

  it("cambiar la contraseña exige la actual, valida la nueva y cierra las otras sesiones", async () => {
    await createUser({ mustChange: true });
    const a = await auth.login("medica", PASSWORD, client);
    const b = await auth.login("medica", PASSWORD, client);
    if (!a.ok || !b.ok) throw new Error("login");
    const s = await sessionFor(a.sessionToken);
    expect(await auth.changePassword(s, "mal", "otra-clave-bien-larga", client)).toMatchObject({ ok: false });
    expect(await auth.changePassword(s, PASSWORD, "corta", client)).toMatchObject({ ok: false });
    expect(await auth.changePassword(s, PASSWORD, "medica-12345678", client)).toMatchObject({ ok: false });
    expect(await auth.changePassword(s, PASSWORD, "otra-clave-bien-larga", client)).toEqual({ ok: true });
    expect(await auth.getSession(b.sessionToken)).toBeNull();
    expect((await sessionFor(a.sessionToken)).user.mustChangePassword).toBe(false);
  });

  it("un usuario solo puede cerrar sus propias sesiones", async () => {
    await createUser();
    await createUser({ username: "otro" });
    const mine = await auth.login("medica", PASSWORD, client);
    const theirs = await auth.login("otro", PASSWORD, client);
    if (!mine.ok || !theirs.ok) throw new Error("login");
    await auth.revokeSession(await sessionFor(mine.sessionToken), sha256(theirs.sessionToken), client);
    expect(await auth.getSession(theirs.sessionToken)).not.toBeNull();
  });

  it("cerrar las demás sesiones deja solo la actual", async () => {
    await createUser();
    const a = await auth.login("medica", PASSWORD, client);
    const b = await auth.login("medica", PASSWORD, client);
    if (!a.ok || !b.ok) throw new Error("login");
    await auth.revokeOtherSessions(await sessionFor(a.sessionToken), client);
    expect(await auth.getSession(a.sessionToken)).not.toBeNull();
    expect(await auth.getSession(b.sessionToken)).toBeNull();
  });

  // --- Refuerzos de la etapa 7 (docs/revision-seguridad.md) ---

  it("saber la contraseña no permite probar códigos 2FA sin límite", async () => {
    await createUser();
    // Cambia de IP en cada intento y vuelve a entrar antes de llegar al bloqueo.
    for (let i = 0; i < LOGIN_POLICY.maxUserFailures; i++) {
      const c = { ip: `10.1.0.${i}`, userAgent: "vitest" };
      const r = await auth.login("medica", PASSWORD, c);
      if (!r.ok) throw new Error("bloqueado antes de tiempo");
      expect(await auth.verifySecondFactor(await sessionFor(r.sessionToken), "000000", null, c)).toEqual({
        ok: false,
      });
    }
    expect(await auth.login("medica", PASSWORD, client)).toEqual({ ok: false, reason: "locked" });
  });

  it("con el usuario bloqueado, una sesión pendiente anterior no completa el 2FA", async () => {
    await createUser();
    const r = await auth.login("medica", PASSWORD, client);
    if (!r.ok) throw new Error("login");
    const pending = await sessionFor(r.sessionToken);
    for (let i = 0; i < LOGIN_POLICY.maxUserFailures; i++) await auth.login("medica", "mal", client);
    expect(await auth.verifySecondFactor(pending, await generate({ secret: SECRET }), null, client)).toEqual({
      ok: false,
    });
  });

  it("los códigos probados en paralelo cuentan todos para el bloqueo", async () => {
    const u = await createUser();
    const r = await auth.login("medica", PASSWORD, client);
    if (!r.ok) throw new Error("login");
    const s = await sessionFor(r.sessionToken);
    await Promise.all(
      Array.from({ length: LOGIN_POLICY.maxUserFailures }, () =>
        auth.verifySecondFactor(s, "000000", null, client),
      ),
    );
    const after = await db.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(after.lockedUntil?.getTime()).toBeGreaterThan(Date.now());
    expect(await db.auditLog.count({ where: { action: "auth.locked", entityId: u.id } })).toBe(1);
  });

  it("completar el ingreso pone en cero los fallos anteriores", async () => {
    const u = await createUser();
    await auth.login("medica", "mal", client);
    const r = await auth.login("medica", PASSWORD, client);
    if (!r.ok) throw new Error("login");
    const s = await sessionFor(r.sessionToken);
    await auth.verifySecondFactor(s, await generate({ secret: SECRET }), null, client);
    expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).failedLogins).toBe(0);
  });

  it("los intentos rechazados por IP bloqueada no prolongan el bloqueo", async () => {
    // En el hospital todas las PC salen por la misma IP: insistir no puede dejar afuera a todo el servicio.
    await createUser();
    const vencido = new Date(Date.now() - (LOGIN_POLICY.ipWindowMinutes + 1) * 60_000);
    const ip = "10.9.9.8";
    await db.loginAttempt.createMany({
      data: Array.from({ length: LOGIN_POLICY.maxIpFailures }, () => ({
        username: "x",
        ip,
        success: false,
        reason: "unknown_user",
        at: vencido,
      })),
    });
    await db.loginAttempt.createMany({
      data: Array.from({ length: LOGIN_POLICY.maxIpFailures }, () => ({
        username: "medica",
        ip,
        success: false,
        reason: "ip_blocked",
      })),
    });
    expect(await auth.login("medica", PASSWORD, { ip })).toMatchObject({ ok: true });
  });
});
