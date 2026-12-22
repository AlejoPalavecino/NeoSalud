import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/server/db/client";
import { env, isServerEnv } from "@/server/env";
import { validIp } from "./security-log";
import { createAuthService, type Client, type CurrentSession } from "./service";

// Puente entre el servicio de autenticación y Next (cookies, encabezados, redirecciones).

export const auth = createAuthService(prisma);

export const SESSION_COOKIE = "neosalud_session";
export const DEVICE_COOKIE = "neosalud_device";

function secureCookies(): boolean {
  return env().COOKIE_SECURE ?? isServerEnv(env().NEOSALUD_ENV);
}

export async function setSessionCookie(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: secureCookies(),
    sameSite: "lax",
    path: "/",
    maxAge: env().SESSION_MAX_HOURS * 3600,
  });
}

export async function setDeviceCookie(token: string) {
  (await cookies()).set(DEVICE_COOKIE, token, {
    httpOnly: true,
    secure: secureCookies(),
    sameSite: "lax",
    path: "/",
    maxAge: 400 * 24 * 3600,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function readDeviceCookie() {
  return (await cookies()).get(DEVICE_COOKIE)?.value ?? null;
}

/**
 * IP y navegador del pedido. La IP sale de X-Forwarded-For solo detrás del proxy propio
 * (TRUST_PROXY=true): sin él, cualquiera podría inventar ese encabezado y esquivar el límite por IP.
 */
export async function currentClient(): Promise<Client> {
  const h = await headers();
  const forwarded = env().TRUST_PROXY ? h.get("x-forwarded-for") : null;
  return { ip: validIp(forwarded?.split(",").at(-1)), userAgent: h.get("user-agent") };
}

export async function currentSession(): Promise<CurrentSession | null> {
  return auth.getSession((await cookies()).get(SESSION_COOKIE)?.value);
}

/** Sesión con contraseña y 2FA completos, sin cambio de contraseña pendiente. Si no, redirige. */
export async function requireUser(): Promise<CurrentSession> {
  const s = await currentSession();
  if (!s) redirect("/ingresar");
  if (!s.mfaVerified) redirect(s.user.hasTotp ? "/ingresar/codigo" : "/ingresar/configurar-2fa");
  if (s.user.mustChangePassword) redirect("/ingresar/cambiar-clave");
  return s;
}

/** Sesión que pasó la contraseña pero todavía no el 2FA (pantallas de ingreso). */
export async function requirePendingSession(): Promise<CurrentSession> {
  const s = await currentSession();
  if (!s) redirect("/ingresar");
  return s;
}
