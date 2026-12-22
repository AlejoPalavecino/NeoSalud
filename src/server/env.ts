import { z } from "zod";

// Variables de entorno validadas al arrancar (src/instrumentation.ts): si falta algo, el servidor no inicia.

/** Claves de desarrollo y de CI que están en el repositorio: nunca sirven en la VPS. */
const PUBLIC_KEYS = [
  "bG9jYWwtc29sby1kYXRvcy1maWN0aWNpb3MtMzJiISE=", // docker-compose.yml
  "Y2ktb25seS1rZXktMzItYnl0ZXMtbG9uZy0hISEhISE=", // .github/workflows/ci.yml
];

const flag = z.enum(["true", "false"]).transform((v) => v === "true");

/** Ambientes que corren en la VPS, a los que se llega desde internet. */
export const isServerEnv = (name: string) => name === "preprod" || name === "prod";

export const envSchema = z
  .object({
    NEOSALUD_ENV: z.enum(["dev", "test", "preprod", "prod"]).default("dev"),
    DATABASE_URL: z.string().url(),
    NEOSALUD_SECRET_KEY: z
      .string()
      .refine((v) => Buffer.from(v, "base64").length === 32, "Debe ser una clave de 32 bytes en base64"),
    SESSION_IDLE_MINUTES: z.coerce.number().int().min(5).max(120).default(30),
    SESSION_MAX_HOURS: z.coerce.number().int().min(1).max(24).default(12),
    GOTENBERG_URL: z.string().url().optional(),
    /** true solo detrás del Caddy propio: habilita leer la IP real de X-Forwarded-For. */
    TRUST_PROXY: flag.default(false),
    COOKIE_SECURE: flag.optional(),
  })
  .superRefine((v, ctx) => {
    if (!isServerEnv(v.NEOSALUD_ENV)) return;
    const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (PUBLIC_KEYS.includes(v.NEOSALUD_SECRET_KEY))
      issue(
        "NEOSALUD_SECRET_KEY",
        "Es una clave de desarrollo publicada en el repositorio: generá una propia",
      );
    if (!v.TRUST_PROXY)
      issue("TRUST_PROXY", "Debe ser true en la VPS: sin la IP real no hay límite de intentos por IP");
    if (v.COOKIE_SECURE === false) issue("COOKIE_SECURE", "No puede ser false en la VPS");
    if (!v.GOTENBERG_URL) issue("GOTENBERG_URL", "Falta el servicio de PDF");
  });

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

export function env(): Env {
  cached ??= envSchema.parse(process.env);
  return cached;
}
