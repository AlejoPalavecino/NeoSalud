import type { Permission } from "@/server/access/matrix";
import type { IconName } from "./icons";

// Menú por tarea, igual que la maqueta (maqueta/app.js renderNav). Cada ítem se muestra
// solo a quien tiene su permiso.
export type NavItem = { href: string; label: string; icon: IconName; permission: Permission };

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Clínica",
    items: [
      { href: "/inicio", label: "Inicio", icon: "home", permission: "viewClinical" },
      { href: "/recepciones", label: "Recepciones", icon: "baby", permission: "viewClinical" },
      { href: "/ingresos", label: "Ingreso", icon: "clipboard", permission: "viewClinical" },
      {
        href: "/hospitalizacion",
        label: "Hospitalización y epicrisis",
        icon: "activity",
        permission: "viewClinical",
      },
    ],
  },
  {
    label: "Gestión",
    items: [
      { href: "/importar", label: "Importar datos", icon: "upload", permission: "importFiles" },
      { href: "/tablero", label: "Tablero", icon: "gauge", permission: "viewStats" },
      { href: "/estadisticas", label: "Estadísticas", icon: "chart", permission: "viewStats" },
      { href: "/exportar", label: "Exportar", icon: "download", permission: "exportPseudonymized" },
    ],
  },
  {
    label: "Sistema",
    items: [
      { href: "/configuracion", label: "Configuración", icon: "settings", permission: "viewConfig" },
      { href: "/administracion", label: "Administración", icon: "users", permission: "manageUsers" },
    ],
  },
];
