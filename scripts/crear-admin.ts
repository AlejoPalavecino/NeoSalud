// Primer administrador de una base vacía: tsx scripts/crear-admin.ts <usuario> "<Nombre y apellido>"
import { ZodError } from "zod";
import { createFirstAdmin } from "../src/server/admin/bootstrap";
import { createPrisma } from "../src/server/db/client";

async function main() {
  const [username, fullName] = process.argv.slice(2);
  if (!username || !fullName) throw new Error('Uso: crear-admin <usuario> "<Nombre y apellido>"');
  const db = createPrisma(process.env.DATABASE_URL);
  try {
    const r = await createFirstAdmin(db, username, fullName);
    console.log(`Administrador creado: ${r.user.username}`);
    console.log(`Contraseña temporal (se muestra una sola vez): ${r.temporaryPassword}`);
    console.log("En el primer ingreso configura la verificación en dos pasos y cambia la contraseña.");
  } finally {
    await db.$disconnect();
  }
}

main().catch((e: unknown) => {
  if (e instanceof ZodError) console.error(e.issues.map((i) => i.message).join("\n"));
  else console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
