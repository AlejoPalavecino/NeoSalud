import type { Role } from "@/generated/prisma/enums";
import { writeAudit } from "@/server/audit/audit";
import type { Db, Tx } from "@/server/db/client";
import { env } from "@/server/env";
import { randomBytes } from "node:crypto";
import { decrypt, encrypt, randomToken, sha256 } from "@/server/security/crypto";
import { hashPassword, passwordProblem, verifyPassword } from "@/server/security/password";
import { LOGIN_POLICY } from "./policy";
import { logFailedAccess } from "./security-log";
import { checkTotp, newTotpSecret, totpQrSvg } from "./totp";

// Autenticación (docs/10 §5, ADR-005): contraseña Argon2id + 2FA obligatorio para todos.
// Flujo: contraseña → (sin 2FA: alta de 2FA → códigos de recuperación) o código 2FA
//        → (si corresponde) cambio de contraseña → sistema.
// Hasta completar el 2FA la sesión tiene mfaVerified=false y no da acceso a nada clínico.

export type Client = { ip?: string | null; userAgent?: string | null };

export type SessionUser = {
  id: string;
  username: string;
  fullName: string;
  role: Role;
  license: string | null;
  mustChangePassword: boolean;
  hasTotp: boolean;
};

export type CurrentSession = { id: string; mfaVerified: boolean; createdAt: Date; user: SessionUser };

export type LoginResult =
  | { ok: true; sessionToken: string; next: "mfa" | "enroll" }
  | { ok: false; reason: "invalid" | "locked" | "ip_blocked" };

const GENERIC_FAIL = "invalid" as const;

// Sin caracteres que se confunden al copiarlos a mano (0/O, 1/I). 32 símbolos: sin sesgo con n % 32.
const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// Hash de una contraseña que no existe: se verifica igual cuando el usuario no existe,
// para que el tiempo de respuesta no revele qué usuarios hay.
let dummyHash: Promise<string> | undefined;
function getDummyHash() {
  dummyHash ??= hashPassword(randomToken());
  return dummyHash;
}

function minutesAgo(min: number) {
  return new Date(Date.now() - min * 60_000);
}

function normalizeUsername(u: string) {
  return u.trim().toLowerCase();
}

function toSessionUser(u: {
  id: string;
  username: string;
  fullName: string;
  role: Role;
  license: string | null;
  mustChangePassword: boolean;
  totpSecretEnc: string | null;
}): SessionUser {
  return {
    id: u.id,
    username: u.username,
    fullName: u.fullName,
    role: u.role,
    license: u.license,
    mustChangePassword: u.mustChangePassword,
    hasTotp: Boolean(u.totpSecretEnc),
  };
}

export function createAuthService(db: Db) {
  const key = () => env().NEOSALUD_SECRET_KEY;

  async function recordAttempt(username: string, client: Client, success: boolean, reason?: string) {
    await db.loginAttempt.create({
      data: { username, ip: client.ip ?? null, success, reason: reason ?? null },
    });
    if (!success) logFailedAccess(client.ip, reason);
  }

  /**
   * Suma un fallo al usuario y lo bloquea al llegar al máximo. El incremento lo hace la base, así
   * varios intentos simultáneos cuentan todos. Devuelve si quedó bloqueado.
   */
  async function registerFailure(
    tx: Tx,
    user: { id: string; username: string; role: Role },
    client: Client,
    reason: string,
  ): Promise<boolean> {
    const { failedLogins } = await tx.user.update({
      where: { id: user.id },
      data: { failedLogins: { increment: 1 } },
      select: { failedLogins: true },
    });
    await tx.loginAttempt.create({
      data: { username: user.username, ip: client.ip ?? null, success: false, reason },
    });
    if (failedLogins < LOGIN_POLICY.maxUserFailures) return false;
    await tx.user.update({
      where: { id: user.id },
      data: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOGIN_POLICY.userLockMinutes * 60_000) },
    });
    await writeAudit(tx, {
      userId: user.id,
      role: user.role,
      action: "auth.locked",
      entity: "user",
      entityId: user.id,
      ip: client.ip,
      diff: { minutes: LOGIN_POLICY.userLockMinutes, reason },
    });
    return true;
  }

  async function login(usernameRaw: string, password: string, client: Client): Promise<LoginResult> {
    const username = normalizeUsername(usernameRaw);

    if (client.ip) {
      const ipFailures = await db.loginAttempt.count({
        where: {
          ip: client.ip,
          success: false,
          at: { gte: minutesAgo(LOGIN_POLICY.ipWindowMinutes) },
          // Los rechazos por el propio bloqueo no cuentan: si no, insistir lo prolongaría sin fin, y en
          // el hospital muchas computadoras salen a internet con la misma IP.
          OR: [{ reason: null }, { reason: { not: "ip_blocked" } }],
        },
      });
      if (ipFailures >= LOGIN_POLICY.maxIpFailures) {
        await recordAttempt(username, client, false, "ip_blocked");
        return { ok: false, reason: "ip_blocked" };
      }
    }

    const user = await db.user.findUnique({ where: { username } });
    if (!user || !user.active) {
      await verifyPassword(await getDummyHash(), password);
      await recordAttempt(username, client, false, user ? "inactive" : "unknown_user");
      return { ok: false, reason: GENERIC_FAIL };
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      await recordAttempt(username, client, false, "locked");
      return { ok: false, reason: "locked" };
    }

    if (!(await verifyPassword(user.passwordHash, password))) {
      const lock = await db.$transaction((tx) => registerFailure(tx, user, client, "bad_password"));
      logFailedAccess(client.ip, "bad_password");
      return { ok: false, reason: lock ? "locked" : GENERIC_FAIL };
    }

    const token = randomToken();
    await db.$transaction(async (tx) => {
      // Los fallos se ponen en cero recién al completar el 2FA: si alcanzara con la contraseña, quien la
      // conozca podría volver a entrar cada pocos intentos y probar códigos sin límite.
      await tx.session.create({
        data: {
          id: sha256(token),
          userId: user.id,
          mfaVerified: false,
          expiresAt: new Date(Date.now() + env().SESSION_MAX_HOURS * 3_600_000),
          ip: client.ip ?? null,
          userAgent: client.userAgent?.slice(0, 300) ?? null,
        },
      });
      await tx.loginAttempt.create({
        data: { username, ip: client.ip ?? null, success: true, reason: "password_ok" },
      });
      await writeAudit(tx, {
        userId: user.id,
        role: user.role,
        action: "auth.password_ok",
        entity: "user",
        entityId: user.id,
        ip: client.ip,
      });
    });
    return { ok: true, sessionToken: token, next: user.totpSecretEnc ? "mfa" : "enroll" };
  }

  /** Sesión vigente (por inactividad y por vencimiento absoluto) o null. Renueva lastSeenAt. */
  async function getSession(token: string | undefined | null): Promise<CurrentSession | null> {
    if (!token) return null;
    const id = sha256(token);
    const s = await db.session.findUnique({ where: { id }, include: { user: true } });
    if (!s) return null;
    const now = Date.now();
    const idleLimit = env().SESSION_IDLE_MINUTES * 60_000;
    if (s.expiresAt.getTime() <= now || now - s.lastSeenAt.getTime() > idleLimit || !s.user.active) {
      await db.session.deleteMany({ where: { id } });
      return null;
    }
    if (now - s.lastSeenAt.getTime() > LOGIN_POLICY.touchEverySeconds * 1000) {
      await db.session.update({ where: { id }, data: { lastSeenAt: new Date(now) } });
    }
    return { id: s.id, mfaVerified: s.mfaVerified, createdAt: s.createdAt, user: toSessionUser(s.user) };
  }

  async function registerDevice(
    tx: Parameters<Parameters<Db["$transaction"]>[0]>[0],
    user: SessionUser,
    deviceToken: string | null | undefined,
    client: Client,
  ): Promise<{ deviceToken: string; newDevice: boolean }> {
    const token = deviceToken || randomToken();
    const deviceHash = sha256(token);
    const known = await tx.knownDevice.findUnique({
      where: { userId_deviceHash: { userId: user.id, deviceHash } },
    });
    if (known) {
      await tx.knownDevice.update({ where: { id: known.id }, data: { lastSeen: new Date() } });
      return { deviceToken: token, newDevice: false };
    }
    await tx.knownDevice.create({
      data: { userId: user.id, deviceHash, userAgent: client.userAgent?.slice(0, 300) ?? null },
    });
    await writeAudit(tx, {
      userId: user.id,
      role: user.role,
      action: "auth.new_device",
      entity: "user",
      entityId: user.id,
      ip: client.ip,
      diff: { userAgent: client.userAgent?.slice(0, 300) ?? null },
    });
    return { deviceToken: token, newDevice: true };
  }

  /** Verifica el código 2FA (o un código de recuperación) y completa el login. */
  async function verifySecondFactor(
    session: CurrentSession,
    code: string,
    deviceToken: string | null | undefined,
    client: Client,
  ): Promise<{ ok: true; deviceToken: string; newDevice: boolean } | { ok: false }> {
    const result = await db.$transaction(async (tx) => {
      // Fila del usuario tomada: los códigos se verifican de a uno, aunque lleguen juntos.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${session.user.id}::uuid FOR UPDATE`;
      const user = await tx.user.findUniqueOrThrow({ where: { id: session.user.id } });
      if (!user.totpSecretEnc) return { ok: false as const };
      if (user.lockedUntil && user.lockedUntil > new Date()) {
        await tx.session.deleteMany({ where: { id: session.id } });
        return { ok: false as const };
      }

      const clean = code.trim();
      let method: "totp" | "recovery" | null = null;
      if (await checkTotp(decrypt(user.totpSecretEnc, key()), clean)) {
        method = "totp";
      } else {
        const codeHash = sha256(clean.toUpperCase().replace(/[\s-]/g, ""));
        const rc = await tx.recoveryCode.findFirst({ where: { userId: user.id, codeHash, usedAt: null } });
        if (rc) {
          method = "recovery";
          await tx.recoveryCode.update({ where: { id: rc.id }, data: { usedAt: new Date() } });
        }
      }

      if (!method) {
        const lock = await registerFailure(tx, user, client, "bad_2fa");
        if (lock) await tx.session.deleteMany({ where: { id: session.id } });
        return { ok: false as const, failed: true };
      }

      await tx.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
      await tx.session.update({
        where: { id: session.id },
        data: { mfaVerified: true, lastSeenAt: new Date() },
      });
      await writeAudit(tx, {
        userId: user.id,
        role: user.role,
        action: method === "recovery" ? "auth.login_recovery_code" : "auth.login",
        entity: "user",
        entityId: user.id,
        ip: client.ip,
      });
      const device = await registerDevice(tx, session.user, deviceToken, client);
      return { ok: true as const, ...device };
    });
    if (result.ok) return result;
    if (result.failed) logFailedAccess(client.ip, "bad_2fa");
    return { ok: false };
  }

  /** Alta de 2FA: genera (o reutiliza) el secreto pendiente de la sesión y devuelve el QR. */
  async function startTotpEnrollment(session: CurrentSession) {
    if (session.user.hasTotp) throw new Error("El usuario ya tiene 2FA");
    const current = await db.session.findUniqueOrThrow({ where: { id: session.id } });
    let secret: string;
    if (current.pendingTotpSecretEnc) {
      secret = decrypt(current.pendingTotpSecretEnc, key());
    } else {
      secret = newTotpSecret();
      await db.session.update({
        where: { id: session.id },
        data: { pendingTotpSecretEnc: encrypt(secret, key()) },
      });
    }
    return { secret, qrSvg: await totpQrSvg(secret, session.user.username) };
  }

  /** Confirma el alta con el primer código. Devuelve los códigos de recuperación (se muestran una sola vez). */
  async function confirmTotpEnrollment(
    session: CurrentSession,
    code: string,
    deviceToken: string | null | undefined,
    client: Client,
  ): Promise<{ ok: true; recoveryCodes: string[]; deviceToken: string } | { ok: false }> {
    const current = await db.session.findUniqueOrThrow({ where: { id: session.id } });
    if (!current.pendingTotpSecretEnc) return { ok: false };
    const secret = decrypt(current.pendingTotpSecretEnc, key());
    if (!(await checkTotp(secret, code))) return { ok: false };

    const codes = Array.from({ length: LOGIN_POLICY.recoveryCodes }, () => {
      const raw = Array.from(randomBytes(10), (n) => RECOVERY_ALPHABET[n % RECOVERY_ALPHABET.length]).join(
        "",
      );
      return `${raw.slice(0, 5)}-${raw.slice(5)}`;
    });

    return db.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: session.user.id },
        data: {
          totpSecretEnc: encrypt(secret, key()),
          totpEnabledAt: new Date(),
          failedLogins: 0,
          lockedUntil: null,
        },
      });
      await tx.recoveryCode.deleteMany({ where: { userId: session.user.id } });
      await tx.recoveryCode.createMany({
        data: codes.map((c) => ({ userId: session.user.id, codeHash: sha256(c.replace("-", "")) })),
      });
      await tx.session.update({
        where: { id: session.id },
        data: { mfaVerified: true, pendingTotpSecretEnc: null, lastSeenAt: new Date() },
      });
      await writeAudit(tx, {
        userId: session.user.id,
        role: session.user.role,
        action: "auth.totp_enabled",
        entity: "user",
        entityId: session.user.id,
        ip: client.ip,
      });
      const device = await registerDevice(tx, session.user, deviceToken, client);
      return { ok: true as const, recoveryCodes: codes, deviceToken: device.deviceToken };
    });
  }

  async function changePassword(
    session: CurrentSession,
    current: string,
    next: string,
    client: Client,
  ): Promise<{ ok: true } | { ok: false; message: string }> {
    const user = await db.user.findUniqueOrThrow({ where: { id: session.user.id } });
    if (!(await verifyPassword(user.passwordHash, current)))
      return { ok: false, message: "La contraseña actual no es correcta." };
    const problem = passwordProblem(next, user.username);
    if (problem) return { ok: false, message: problem };
    if (await verifyPassword(user.passwordHash, next))
      return { ok: false, message: "La contraseña nueva tiene que ser distinta de la actual." };
    const passwordHash = await hashPassword(next);
    await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { passwordHash, mustChangePassword: false } });
      // Cierra las demás sesiones del usuario.
      await tx.session.deleteMany({ where: { userId: user.id, id: { not: session.id } } });
      await writeAudit(tx, {
        userId: user.id,
        role: user.role,
        action: "auth.password_changed",
        entity: "user",
        entityId: user.id,
        ip: client.ip,
      });
    });
    return { ok: true };
  }

  async function logout(session: CurrentSession, client: Client) {
    await db.$transaction(async (tx) => {
      await tx.session.deleteMany({ where: { id: session.id } });
      await writeAudit(tx, {
        userId: session.user.id,
        role: session.user.role,
        action: "auth.logout",
        entity: "user",
        entityId: session.user.id,
        ip: client.ip,
      });
    });
  }

  async function listSessions(userId: string) {
    return db.session.findMany({
      where: { userId, mfaVerified: true },
      orderBy: { lastSeenAt: "desc" },
      select: { id: true, createdAt: true, lastSeenAt: true, ip: true, userAgent: true },
    });
  }

  /** Cierra una sesión del propio usuario (por su id, que es el hash del token). */
  async function revokeSession(session: CurrentSession, targetId: string, client: Client) {
    await db.$transaction(async (tx) => {
      const { count } = await tx.session.deleteMany({ where: { id: targetId, userId: session.user.id } });
      if (count)
        await writeAudit(tx, {
          userId: session.user.id,
          role: session.user.role,
          action: "auth.session_revoked",
          entity: "user",
          entityId: session.user.id,
          ip: client.ip,
        });
    });
  }

  /** Cierra todas las sesiones del usuario menos la actual. */
  async function revokeOtherSessions(session: CurrentSession, client: Client) {
    await db.$transaction(async (tx) => {
      const { count } = await tx.session.deleteMany({
        where: { userId: session.user.id, id: { not: session.id } },
      });
      if (count)
        await writeAudit(tx, {
          userId: session.user.id,
          role: session.user.role,
          action: "auth.session_revoked",
          entity: "user",
          entityId: session.user.id,
          ip: client.ip,
          diff: { closed: count },
        });
    });
  }

  /**
   * Vuelve a verificar la identidad antes de firmar (contraseña + código 2FA, docs/10 §5).
   * Cuenta como intento fallido si no coincide: después de 5 se bloquea el usuario.
   */
  async function reauthenticate(
    userId: string,
    password: string,
    code: string,
    client: Client,
  ): Promise<boolean> {
    const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
    const ok =
      user.active &&
      Boolean(user.totpSecretEnc) &&
      (await verifyPassword(user.passwordHash, password)) &&
      (await checkTotp(decrypt(user.totpSecretEnc!, key()), code));
    if (ok) {
      await db.user.update({ where: { id: userId }, data: { failedLogins: 0 } });
      return true;
    }
    await db.$transaction(async (tx) => {
      const lock = await registerFailure(tx, user, client, "bad_reauth");
      if (lock) await tx.session.deleteMany({ where: { userId } });
    });
    logFailedAccess(client.ip, "bad_reauth");
    return false;
  }

  return {
    reauthenticate,
    revokeOtherSessions,
    login,
    getSession,
    verifySecondFactor,
    startTotpEnrollment,
    confirmTotpEnrollment,
    changePassword,
    logout,
    listSessions,
    revokeSession,
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
