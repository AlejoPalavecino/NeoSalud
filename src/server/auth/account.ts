import { prisma } from "@/server/db/client";

const LABELS: Record<string, string> = {
  "auth.login": "Ingreso",
  "auth.login_recovery_code": "Ingreso con código de recuperación",
  "auth.new_device": "Ingreso desde un dispositivo nuevo",
  "auth.locked": "Bloqueo por intentos fallidos",
  "auth.password_changed": "Cambio de contraseña",
  "auth.totp_enabled": "Activación de la verificación en dos pasos",
  "auth.session_revoked": "Cierre de una sesión",
};

/** Últimos eventos de seguridad del usuario, para «Mi cuenta». */
export async function recentSecurityEvents(userId: string, take = 10) {
  const rows = await prisma.auditLog.findMany({
    where: { entity: "user", entityId: userId, action: { in: Object.keys(LABELS) } },
    orderBy: { id: "desc" },
    take,
    select: { id: true, at: true, action: true, ip: true },
  });
  return rows.map((r) => ({ id: r.id.toString(), at: r.at, label: LABELS[r.action] ?? r.action, ip: r.ip }));
}
