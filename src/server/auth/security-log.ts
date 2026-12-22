import { isIP } from "node:net";

/** IP válida o null: lo que no es una IP no se guarda ni se registra. */
export function validIp(value: string | null | undefined): string | null {
  const ip = value?.trim() ?? "";
  return isIP(ip) ? ip : null;
}

/**
 * Una línea por acceso fallido, para que fail2ban bloquee la IP en la VPS (docs/10 §5).
 * El formato lo lee docker/vps/fail2ban/filter.d/neosalud.conf: cambiarlos juntos.
 * Nunca lleva el nombre de usuario (alguien puede escribir ahí su contraseña) ni datos clínicos.
 */
export function logFailedAccess(ip: string | null | undefined, reason = "invalid"): void {
  const valid = validIp(ip);
  // Los rechazos por bloqueo ya vigente no suman (ver LOGIN_POLICY.ipWindowMinutes).
  if (valid && reason !== "ip_blocked" && reason !== "locked")
    console.warn(`neosalud-acceso fallido ip=${valid} motivo=${reason}`);
}
