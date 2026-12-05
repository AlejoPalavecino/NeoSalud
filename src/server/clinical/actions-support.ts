import { z } from "zod";
import { ClinicalRuleError, VersionConflictError } from "./census";

/** Mensaje legible para el usuario a partir de un error del servicio (sin detalles internos). */
export function userMessage(e: unknown): string {
  if (e instanceof VersionConflictError || e instanceof ClinicalRuleError) return e.message;
  if (e instanceof z.ZodError) return e.issues.map((i) => i.message).join(" · ");
  if (
    e instanceof Error &&
    /inexistente|inactivo|Solo se|no puede ser|ya está en|se indica a/.test(e.message)
  )
    return e.message;
  return "No se pudo guardar. Probá de nuevo; si sigue fallando, avisá a sistemas.";
}
