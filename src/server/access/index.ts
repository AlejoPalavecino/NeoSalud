import { notFound } from "next/navigation";
import { cache } from "react";
import type { Role } from "@/generated/prisma/enums";
import { requireUser } from "@/server/auth";
import type { CurrentSession } from "@/server/auth/service";
import { prisma } from "@/server/db/client";
import { effectiveFrom, type Permission } from "./matrix";

export { Role } from "@/generated/prisma/enums";
export { can, LOCKED, PERMISSIONS, ROLE_LABELS, ROLE_PERMISSIONS, type Permission } from "./matrix";

/** Permisos efectivos del rol (una consulta por pedido). */
export const permissionsFor = cache(async (role: Role): Promise<Set<Permission>> => {
  const overrides = await prisma.rolePermission.findMany({ where: { role } });
  return effectiveFrom(role, overrides);
});

export async function hasPermission(session: CurrentSession, permission: Permission): Promise<boolean> {
  return (await permissionsFor(session.user.role)).has(permission);
}

export class ForbiddenError extends Error {
  constructor(permission: Permission) {
    super(`Permiso requerido: ${permission}`);
    this.name = "ForbiddenError";
  }
}

/**
 * Exige sesión completa y el permiso. Toda Server Action la llama
 * (lo verifica tests/static/server-actions.test.ts).
 */
export async function requirePermission(permission: Permission): Promise<CurrentSession> {
  const session = await requireUser();
  if (!(await hasPermission(session, permission))) throw new ForbiddenError(permission);
  return session;
}

/** Igual que requirePermission, pero para páginas: sin permiso muestra «no encontrada». */
export async function requirePagePermission(permission: Permission): Promise<CurrentSession> {
  const session = await requireUser();
  if (!(await hasPermission(session, permission))) notFound();
  return session;
}
