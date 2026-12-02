import { createHmac } from "node:crypto";
import { env } from "@/server/env";

// Seudónimo estable para exportaciones sin identificación: HMAC-SHA256 del ID de la
// internación (NEO-AAAA-NNNNNN) con la clave del servidor. El mismo paciente da el mismo código en cada exportación y
// no se puede volver al paciente sin la clave (la maqueta numeraba por posición).
export function pseudonym(code: string): string {
  const key = Buffer.from(env().NEOSALUD_SECRET_KEY, "base64");
  const h = createHmac("sha256", key).update(`neosalud:seudonimo:${code}`).digest("hex");
  return `PSN-${h.slice(0, 12).toUpperCase()}`;
}
