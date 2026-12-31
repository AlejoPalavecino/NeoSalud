import { createPrisma } from "@/server/db/client";

export const hasDb = Boolean(process.env.TEST_DATABASE_URL);

export function testPrisma() {
  return createPrisma(process.env.TEST_DATABASE_URL);
}

/** Vacía las tablas entre tests. audit_logs no se puede vaciar (es inmutable): los tests no dependen de su tamaño. */
export async function resetDb(prisma: ReturnType<typeof testPrisma>) {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "sessions", "recovery_codes", "known_devices", "login_attempts", "users", "sector_stays", "record_sections", "clinical_events", "admissions", "patients", "admission_counters", "sectors", "role_permissions", "financiers", "indication_templates", "import_batches", "import_rows", "receptions", "reception_counters", "bed_periods", "indication_sheets" CASCADE',
  );
}
