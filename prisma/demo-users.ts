// Usuarios ficticios para desarrollo y demostración local. NUNCA en producción.
import { Role } from "../src/generated/prisma/enums";

export const DEMO_PASSWORD = "NeoSalud.demo.2026";

/**
 * Secreto 2FA compartido por los usuarios demo, para poder entrar sin configurar uno por persona.
 * Se carga una vez en la app de autenticación (docs/guia-instalacion-local.md).
 */
export const DEMO_TOTP_SECRET = "NEOSALUDDEMOLOCALNOUSARENPRODUCC";

export const DEMO_USERS: { username: string; fullName: string; role: Role; license?: string }[] = [
  {
    username: "planta",
    fullName: "Dra. Paula Planta (demo)",
    role: Role.STAFF_NEONATOLOGIST,
    license: "MN 000001",
  },
  {
    username: "guardia",
    fullName: "Dr. Gustavo Guardia (demo)",
    role: Role.ON_CALL_PHYSICIAN,
    license: "MN 000002",
  },
  {
    username: "residente",
    fullName: "Dra. Rocío Residente (demo)",
    role: Role.RESIDENT,
    license: "MN 000005",
  },
  { username: "enfermeria", fullName: "Lic. Elena Enfermería (demo)", role: Role.NURSING },
  {
    username: "jefatura",
    fullName: "Dra. Julia Jefatura (demo)",
    role: Role.HEAD_OF_SERVICE,
    license: "MN 000003",
  },
  { username: "direccion", fullName: "Lic. Diego Dirección (demo)", role: Role.MANAGEMENT },
  { username: "admin", fullName: "Admin TI (demo)", role: Role.IT_ADMIN },
  // Sin 2FA y con cambio de contraseña obligatorio: para ver el primer ingreso.
  { username: "nuevo", fullName: "Usuario Nuevo (demo)", role: Role.ON_CALL_PHYSICIAN, license: "MN 000004" },
];
