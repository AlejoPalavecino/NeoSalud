import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth";
import type { CurrentSession } from "@/server/auth/service";
import { can, type Permission } from "./matrix";

export { can, PERMISSIONS, ROLE_LABELS, ROLE_PERMISSIONS, type Permission } from "./matrix";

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
  if (!can(session.user.role, permission)) throw new ForbiddenError(permission);
  return session;
}

/** Igual que requirePermission, pero para páginas: sin permiso muestra «no encontrada». */
export async function requirePagePermission(permission: Permission): Promise<CurrentSession> {
  const session = await requireUser();
  if (!can(session.user.role, permission)) notFound();
  return session;
}
