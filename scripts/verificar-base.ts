// Verifica una base (la restaurada desde un backup, o la que está en uso). Solo muestra cantidades.
import { verifyDatabase } from "../src/server/admin/verify-database";
import { createPrisma } from "../src/server/db/client";

async function main() {
  const db = createPrisma(process.env.DATABASE_URL);
  const r = await verifyDatabase(db);
  await db.$disconnect();
  console.log(
    `usuarios=${r.users} internaciones=${r.admissions} documentos_firmados=${r.signedDocuments} ` +
      `bitacora=${r.auditRows} ultimo_movimiento=${r.lastAudit?.toISOString() ?? "ninguno"}`,
  );
  for (const p of r.problems) console.error(`PROBLEMA: ${p}`);
  if (r.problems.length) process.exit(1);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
