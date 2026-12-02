import type { Role } from "@/generated/prisma/enums";

// Matriz de permisos por rol (docs/01 §4 y permisos de la maqueta, maqueta/data.js ROLES).
// Es la ÚNICA fuente de verdad: pantallas, menú y Server Actions consultan esta tabla.
// Más adelante la jefatura podrá ajustar permisos por rol desde Administración (como en la maqueta).

export const PERMISSIONS = {
  viewClinical: "Ver pacientes e historias",
  createPatient: "Ingresar pacientes",
  editClinical: "Cargar datos clínicos",
  signDocuments: "Firmar ingresos y epicrisis",
  importFiles: "Importar planillas Excel",
  viewStats: "Ver estadísticas",
  exportPseudonymized: "Exportar datos sin identificación",
  exportFull: "Exportar la base completa con identificación",
  viewConfig: "Ver la configuración del servicio",
  manageConfig: "Modificar la configuración, catálogos y plantillas",
  manageUsers: "Administrar usuarios",
  viewAudit: "Ver la auditoría",
} as const;

export type Permission = keyof typeof PERMISSIONS;

const CLINICAL_LOAD: Permission[] = [
  "viewClinical",
  "createPatient",
  "editClinical",
  "viewStats",
  "viewConfig",
];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  HEAD_OF_SERVICE: [
    ...CLINICAL_LOAD,
    "signDocuments",
    "importFiles",
    "exportPseudonymized",
    "exportFull",
    "manageConfig",
    "manageUsers",
    "viewAudit",
  ],
  STAFF_NEONATOLOGIST: [
    ...CLINICAL_LOAD,
    "signDocuments",
    "importFiles",
    "exportPseudonymized",
    "exportFull",
  ],
  ON_CALL_PHYSICIAN: [...CLINICAL_LOAD, "signDocuments", "importFiles"],
  RESIDENT: [...CLINICAL_LOAD],
  NURSING: [...CLINICAL_LOAD, "importFiles"],
  MANAGEMENT: ["viewClinical", "viewStats", "exportPseudonymized", "viewConfig"],
  // Administración técnica: sin acceso a texto clínico (docs/01 §4).
  IT_ADMIN: ["manageUsers", "viewAudit"],
};

export const ROLE_LABELS: Record<Role, string> = {
  HEAD_OF_SERVICE: "Jefatura de Neonatología",
  STAFF_NEONATOLOGIST: "Neonatología de planta",
  ON_CALL_PHYSICIAN: "Guardia médica",
  RESIDENT: "Residencia",
  NURSING: "Enfermería",
  MANAGEMENT: "Dirección · solo consulta",
  IT_ADMIN: "Administración TI",
};

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/** Permisos que no se pueden cambiar desde Administración (maqueta: «fijo»). */
export const LOCKED: Partial<Record<Role, Partial<Record<Permission, boolean>>>> = {
  // La jefatura no puede quitarse la administración: dejaría el servicio sin quien administre.
  HEAD_OF_SERVICE: { manageUsers: true },
  // Administración TI: sin acceso a datos clínicos (docs/01 §4), siempre administra usuarios.
  IT_ADMIN: {
    manageUsers: true,
    viewClinical: false,
    createPatient: false,
    editClinical: false,
    signDocuments: false,
    importFiles: false,
    viewStats: false,
    exportPseudonymized: false,
    exportFull: false,
  },
};

/** Permisos efectivos: matriz por defecto + ajustes de la jefatura + permisos fijos. */
export function effectiveFrom(
  role: Role,
  overrides: readonly { permission: string; granted: boolean }[],
): Set<Permission> {
  const set = new Set<Permission>(ROLE_PERMISSIONS[role]);
  for (const o of overrides) {
    if (!(o.permission in PERMISSIONS)) continue;
    if (o.granted) set.add(o.permission as Permission);
    else set.delete(o.permission as Permission);
  }
  for (const [p, v] of Object.entries(LOCKED[role] ?? {})) {
    if (v) set.add(p as Permission);
    else set.delete(p as Permission);
  }
  return set;
}
