import type { Prisma } from "@/generated/prisma/client";
import type { Db } from "@/server/db/client";

// Consulta de la bitácora (maqueta auditHtml), filtrable por usuario, tipo de acción, registro y fecha.

export const ACTION_LABELS: Record<string, string> = {
  "auth.password_ok": "Contraseña correcta (falta 2FA)",
  "auth.login": "Ingreso",
  "auth.login_recovery_code": "Ingreso con código de recuperación",
  "auth.new_device": "Ingreso desde un dispositivo nuevo",
  "auth.locked": "Bloqueo por intentos fallidos",
  "auth.logout": "Salida",
  "auth.password_changed": "Cambio de contraseña",
  "auth.totp_enabled": "Activación de 2FA",
  "auth.session_revoked": "Cierre de sesión",
  "admin.user_created": "Alta de usuario",
  "admin.user_updated": "Edición de usuario",
  "admin.user_deactivated": "Baja de usuario",
  "admin.user_reactivated": "Reactivación de usuario",
  "admin.password_reset": "Reinicio de contraseña",
  "admin.totp_reset": "Reinicio de 2FA",
  "admin.permission_changed": "Cambio de permisos",
  "admission.create": "Ingreso rápido",
  "admission.from_reception": "Internación desde Recepciones",
  "reception.create": "Alta de recepción",
  "reception.status28": "Estado a los 28 días",
  "admission.sector_changed": "Pase interno de sector",
  "admission.care_level_changed": "Cambio de nivel de cuidados",
  "admission.isolation_set": "Indicación de aislamiento",
  "admission.isolation_ended": "Suspensión de aislamiento",
  "admission.seed_demo": "Carga de datos de demostración",
  "record.section_saved": "Cambio en la ficha",
  "record.branch_discarded": "Descarte de rama por cambio de cronología",
  "event.created": "Registro agregado en una cronología",
  "event.updated": "Registro editado en una cronología",
  "event.deleted": "Registro eliminado de una cronología",
  "series.saved": "Control de tabla seriada",
  "record.meta_saved": "Diagnósticos, indicaciones o resultados oficiales",
  "document.draft_generated": "Borrador generado",
  "document.draft_saved": "Borrador editado",
  "document.validated": "Validación (firma)",
  "document.amended": "Enmienda",
  "document.pdf": "Descarga de PDF",
  "document.docx": "Descarga en Word",
  "document.summary": "Resumen de internación (sin alta)",
  "document.indications": "Descarga de la hoja de indicaciones",
  "indications.sheet_saved": "Edición de la hoja de indicaciones",
  "indications.sheet_reset": "Hoja de indicaciones: se volvió a traer del ingreso",
  "record.discharge_template": "Plantilla de indicaciones al alta aplicada",
  "config.settings_saved": "Configuración institucional",
  "config.sector_saved": "Cunas de un nivel de cuidados",
  "config.service_beds_saved": "Camas operativas",
  "config.service_beds_removed": "Camas operativas: cambio quitado",
  "config.level_protocol_saved": "Enlace al protocolo de categorización",
  "config.financiers_saved": "Lista de financiadores",
  "config.template_saved": "Plantilla de indicaciones",
  "config.template_created": "Plantilla de indicaciones nueva",
  "user.seed": "Usuario de demostración",
};

export const ACTION_GROUPS = [
  { id: "auth", label: "Acceso" },
  { id: "admin", label: "Administración" },
  { id: "admission", label: "Internaciones" },
  { id: "record", label: "Ficha clínica" },
  { id: "event", label: "Cronologías" },
  { id: "document", label: "Documentos y firmas" },
  { id: "config", label: "Configuración" },
] as const;

export type AuditFilters = {
  userId?: string;
  group?: string;
  entityId?: string;
  from?: string;
  to?: string;
  page?: number;
};

export const AUDIT_PAGE_SIZE = 50;

export async function auditPage(db: Db, f: AuditFilters) {
  const where: Prisma.AuditLogWhereInput = {};
  if (f.userId) where.userId = f.userId;
  if (f.group) where.action = { startsWith: `${f.group}.` };
  if (f.entityId) where.entityId = { contains: f.entityId.trim(), mode: "insensitive" };
  if (f.from || f.to)
    where.at = {
      ...(f.from ? { gte: new Date(`${f.from}T03:00:00Z`) } : {}),
      ...(f.to ? { lt: new Date(new Date(`${f.to}T03:00:00Z`).getTime() + 86_400_000) } : {}),
    };
  const page = Math.max(1, f.page ?? 1);
  const [rows, total, users] = await Promise.all([
    db.auditLog.findMany({
      where,
      orderBy: { id: "desc" },
      skip: (page - 1) * AUDIT_PAGE_SIZE,
      take: AUDIT_PAGE_SIZE,
    }),
    db.auditLog.count({ where }),
    db.user.findMany({ select: { id: true, fullName: true } }),
  ]);
  const nameOf = new Map(users.map((u) => [u.id, u.fullName]));
  return {
    total,
    page,
    pages: Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE)),
    rows: rows.map((r) => ({
      id: r.id.toString(),
      at: r.at,
      user: r.userId ? (nameOf.get(r.userId) ?? "Usuario eliminado") : "Sistema",
      role: r.role,
      action: ACTION_LABELS[r.action] ?? r.action,
      entity: r.entity,
      entityId: r.entity === "user" ? (nameOf.get(r.entityId ?? "") ?? r.entityId) : r.entityId,
      ip: r.ip,
      diff: r.diff,
    })),
  };
}
