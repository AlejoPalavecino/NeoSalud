import { envSchema } from "@/server/env";

/** Valida la configuración y termina el proceso si no sirve. Informa los nombres, nunca los valores. */
export function checkEnvOrExit(): void {
  const r = envSchema.safeParse(process.env);
  if (r.success) return;
  for (const i of r.error.issues) console.error(`Configuración inválida · ${i.path.join(".")}: ${i.message}`);
  process.exit(1);
}
