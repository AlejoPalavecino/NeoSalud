import { z } from "zod";

// Variables de entorno validadas al arrancar: si falta algo, el servidor no inicia.
const schema = z.object({
  NEOSALUD_ENV: z.enum(["dev", "test", "preprod", "prod"]).default("dev"),
  DATABASE_URL: z.string().url(),
  NEOSALUD_SECRET_KEY: z
    .string()
    .refine((v) => Buffer.from(v, "base64").length === 32, "Debe ser una clave de 32 bytes en base64"),
  SESSION_IDLE_MINUTES: z.coerce.number().int().min(5).max(120).default(30),
  SESSION_MAX_HOURS: z.coerce.number().int().min(1).max(24).default(12),
  GOTENBERG_URL: z.string().url().optional(),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

export function env(): Env {
  cached ??= schema.parse(process.env);
  return cached;
}
