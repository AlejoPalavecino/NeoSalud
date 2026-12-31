import type { Client } from "pg";

// Usuario de base con el que corre la aplicación en la VPS (docs/10 §5). Las migraciones usan el
// dueño; la aplicación, este, que no puede cambiar tablas ni tocar la bitácora ya escrita.

export const APP_ROLE = "neosalud_app";

/** Únicas tablas de las que la aplicación borra filas. Un borrado nuevo en src/server se agrega acá. */
export const DELETABLE_TABLES = [
  "sessions",
  "recovery_codes",
  "role_permissions",
  "clinical_events",
  "import_rows",
  "bed_periods",
] as const;

/** Crea o actualiza el usuario y sus permisos. Repetible: corre después de cada migración. */
export async function applyAppRole(client: Pick<Client, "query">, password: string): Promise<void> {
  // Alfabeto cerrado: CREATE ROLE no acepta parámetros y la clave va dentro de DATABASE_URL.
  if (!/^[A-Za-z0-9_-]{24,}$/.test(password))
    throw new Error("APP_DB_PASSWORD: al menos 24 caracteres, solo letras, números, guion y guion bajo");
  await client.query("BEGIN");
  try {
    const { rowCount } = await client.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [APP_ROLE]);
    await client.query(
      `${rowCount ? "ALTER" : "CREATE"} ROLE ${APP_ROLE} LOGIN PASSWORD '${password}'
         NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION`,
    );
    await client.query(`
      REVOKE CREATE ON SCHEMA public FROM PUBLIC;
      GRANT USAGE ON SCHEMA public TO ${APP_ROLE};
      REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ${APP_ROLE};
      GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO ${APP_ROLE};
      GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${APP_ROLE};
      GRANT DELETE ON ${DELETABLE_TABLES.map((t) => `"${t}"`).join(", ")} TO ${APP_ROLE};
      REVOKE UPDATE ON "audit_logs" FROM ${APP_ROLE};
      REVOKE ALL ON "_prisma_migrations" FROM ${APP_ROLE};
    `);
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  }
}
