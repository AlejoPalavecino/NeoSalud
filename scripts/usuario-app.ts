// Crea o actualiza el usuario de base de la aplicación. Lo corre docker/migrate.sh con el dueño de la base.
import { Client } from "pg";
import { APP_ROLE, applyAppRole } from "../src/server/db/app-role";

async function main() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await applyAppRole(client, process.env.APP_DB_PASSWORD ?? "");
  } finally {
    await client.end();
  }
  console.log(`Usuario de base ${APP_ROLE}: permisos aplicados.`);
}

main().catch((e: unknown) => {
  // Solo el mensaje: el error completo de pg puede incluir la consulta con la clave.
  console.error(e instanceof Error ? e.message : "No se pudieron aplicar los permisos");
  process.exit(1);
});
