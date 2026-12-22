import { Role } from "@/generated/prisma/enums";
import { writeAudit } from "@/server/audit/audit";
import type { Db } from "@/server/db/client";
import { hashPassword } from "@/server/security/password";
import { AdminRuleError, temporaryPassword, userInputSchema } from "./users";

/**
 * Primer administrador de una base vacía (ADR-003: producción arranca solo con catálogos y esta
 * cuenta). Si ya hay algún usuario se niega: los demás se crean desde Administración.
 */
export async function createFirstAdmin(db: Db, username: string, fullName: string) {
  const data = userInputSchema.parse({ username, fullName, role: Role.IT_ADMIN });
  const password = temporaryPassword();
  const passwordHash = await hashPassword(password);
  const user = await db.$transaction(async (tx) => {
    if (await tx.user.count())
      throw new AdminRuleError("La base ya tiene usuarios: creá los demás desde Administración.");
    const u = await tx.user.create({
      data: { ...data, license: null, passwordHash, mustChangePassword: true },
    });
    await writeAudit(tx, {
      action: "admin.bootstrap",
      entity: "user",
      entityId: u.id,
      diff: { username: u.username, role: u.role },
    });
    return u;
  });
  return { user, temporaryPassword: password };
}
