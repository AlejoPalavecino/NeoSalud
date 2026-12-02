import { randomBytes } from "node:crypto";
import { z } from "zod";
import { Role } from "@/generated/prisma/enums";
import {
  effectiveFrom,
  LOCKED,
  PERMISSIONS,
  ROLE_PERMISSIONS,
  type Permission,
} from "@/server/access/matrix";
import { writeAudit } from "@/server/audit/audit";
import type { Client } from "@/server/auth/service";
import type { Actor } from "@/server/clinical/census";
import type { Db } from "@/server/db/client";
import { hashPassword } from "@/server/security/password";

// Administración de usuarios y permisos (maqueta viewAdmin). La autorización (manageUsers) la hace
// quien llama. Toda acción queda en auditoría.

/** Contraseña temporal legible (se muestra una sola vez al administrador; obliga a cambiarla). */
export function temporaryPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const chars = Array.from(randomBytes(15), (n) => alphabet[n % alphabet.length]).join("");
  return `${chars.slice(0, 5)}-${chars.slice(5, 10)}-${chars.slice(10)}`;
}

export const userInputSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,40}$/, "Usuario: 3 a 40 caracteres (letras, números, punto, guion)"),
  fullName: z.string().trim().min(3, "Ingresá el nombre y apellido").max(120),
  role: z.enum(Object.values(Role) as [Role, ...Role[]], { error: "Rol inválido" }),
  license: z
    .string()
    .trim()
    .max(40)
    .transform((s) => s || null)
    .nullable()
    .optional(),
});

export class AdminRuleError extends Error {}

export async function createUser(
  db: Db,
  actor: Actor,
  input: z.input<typeof userInputSchema>,
  client: Client,
) {
  const data = userInputSchema.parse(input);
  if (await db.user.findUnique({ where: { username: data.username } }))
    throw new AdminRuleError("Ya existe un usuario con ese nombre de usuario.");
  const password = temporaryPassword();
  const passwordHash = await hashPassword(password);
  const user = await db.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: { ...data, license: data.license ?? null, passwordHash, mustChangePassword: true },
    });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "admin.user_created",
      entity: "user",
      entityId: u.id,
      ip: client.ip,
      diff: { username: u.username, fullName: u.fullName, role: u.role },
    });
    return u;
  });
  return { user, temporaryPassword: password };
}

export async function updateUser(
  db: Db,
  actor: Actor,
  userId: string,
  input: Omit<z.input<typeof userInputSchema>, "username">,
  client: Client,
) {
  const data = userInputSchema.omit({ username: true }).parse(input);
  return db.$transaction(async (tx) => {
    const before = await tx.user.findUniqueOrThrow({ where: { id: userId } });
    // Nadie puede quitarse a sí mismo la administración (maqueta saveUserFromModal).
    if (userId === actor.userId && data.role !== before.role) {
      const overrides = await tx.rolePermission.findMany({ where: { role: data.role } });
      if (!effectiveFrom(data.role, overrides).has("manageUsers"))
        throw new AdminRuleError("No podés quitarte la administración a vos mismo.");
    }
    const u = await tx.user.update({
      where: { id: userId },
      data: { ...data, license: data.license ?? null },
    });
    if (before.role !== u.role) await tx.session.deleteMany({ where: { userId } });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "admin.user_updated",
      entity: "user",
      entityId: u.id,
      ip: client.ip,
      diff: {
        from: { fullName: before.fullName, role: before.role, license: before.license },
        to: { fullName: u.fullName, role: u.role, license: u.license },
      },
    });
    return u;
  });
}

export async function setUserActive(db: Db, actor: Actor, userId: string, active: boolean, client: Client) {
  if (userId === actor.userId) throw new AdminRuleError("No podés desactivar tu propio usuario.");
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { active } });
    if (!active) await tx.session.deleteMany({ where: { userId } });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: active ? "admin.user_reactivated" : "admin.user_deactivated",
      entity: "user",
      entityId: userId,
      ip: client.ip,
    });
  });
}

/** Nueva contraseña temporal: cierra sus sesiones y la obliga a cambiarla. */
export async function resetPassword(db: Db, actor: Actor, userId: string, client: Client) {
  const password = temporaryPassword();
  const passwordHash = await hashPassword(password);
  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { passwordHash, mustChangePassword: true, failedLogins: 0, lockedUntil: null },
    });
    await tx.session.deleteMany({ where: { userId } });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "admin.password_reset",
      entity: "user",
      entityId: userId,
      ip: client.ip,
    });
  });
  return password;
}

/** Reinicia el 2FA (teléfono perdido): en el próximo ingreso configura uno nuevo. */
export async function resetTwoFactor(db: Db, actor: Actor, userId: string, client: Client) {
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { totpSecretEnc: null, totpEnabledAt: null } });
    await tx.recoveryCode.deleteMany({ where: { userId } });
    await tx.session.deleteMany({ where: { userId } });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "admin.totp_reset",
      entity: "user",
      entityId: userId,
      ip: client.ip,
    });
  });
}

/** Ajusta un permiso de un rol (maqueta «Roles y permisos»). Los permisos fijos no se cambian. */
export async function setRolePermission(
  db: Db,
  actor: Actor,
  role: Role,
  permission: Permission,
  granted: boolean,
  client: Client,
) {
  if (!(permission in PERMISSIONS)) throw new AdminRuleError("Permiso inexistente.");
  if (LOCKED[role]?.[permission] !== undefined)
    throw new AdminRuleError("Ese permiso es fijo para este rol.");
  await db.$transaction(async (tx) => {
    const isDefault = ROLE_PERMISSIONS[role].includes(permission) === granted;
    if (isDefault) await tx.rolePermission.deleteMany({ where: { role, permission } });
    else
      await tx.rolePermission.upsert({
        where: { role_permission: { role, permission } },
        update: { granted },
        create: { role, permission, granted },
      });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "admin.permission_changed",
      entity: "role",
      entityId: role,
      ip: client.ip,
      diff: { permission, granted },
    });
  });
}
