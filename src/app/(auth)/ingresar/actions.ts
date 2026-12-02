"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import {
  auth,
  clearSessionCookie,
  currentClient,
  currentSession,
  readDeviceCookie,
  setDeviceCookie,
  setSessionCookie,
} from "@/server/auth";

export type FormState = { error?: string } | undefined;

const loginSchema = z.object({ username: z.string().min(1).max(100), password: z.string().min(1).max(200) });

export async function loginAction(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({ username: form.get("username"), password: form.get("password") });
  if (!parsed.success) return { error: "Completá usuario y contraseña." };
  const r = await auth.login(parsed.data.username, parsed.data.password, await currentClient());
  if (!r.ok) {
    if (r.reason === "locked")
      return {
        error: "Usuario bloqueado temporalmente por intentos fallidos. Probá de nuevo en unos minutos.",
      };
    if (r.reason === "ip_blocked")
      return { error: "Demasiados intentos fallidos desde esta conexión. Probá de nuevo más tarde." };
    return { error: "Usuario o contraseña incorrectos." };
  }
  await setSessionCookie(r.sessionToken);
  redirect(r.next === "mfa" ? "/ingresar/codigo" : "/ingresar/configurar-2fa");
}

export async function verifyCodeAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await currentSession();
  if (!session) redirect("/ingresar");
  const code = String(form.get("code") ?? "");
  const r = await auth.verifySecondFactor(session, code, await readDeviceCookie(), await currentClient());
  if (!r.ok) {
    if (!(await currentSession())) redirect("/ingresar?bloqueado=1");
    return { error: "Código incorrecto o vencido. Revisá la hora del teléfono y probá de nuevo." };
  }
  await setDeviceCookie(r.deviceToken);
  redirect(
    session.user.mustChangePassword
      ? "/ingresar/cambiar-clave"
      : `/inicio${r.newDevice ? "?dispositivo=nuevo" : ""}`,
  );
}

export type EnrollState = { error?: string; recoveryCodes?: string[]; deviceToken?: string } | undefined;

// No guarda cookies: si lo hiciera, Next recargaría la página y los códigos de recuperación
// desaparecerían antes de que la persona los anote. La cookie se guarda en finishEnrollmentAction.
export async function confirmEnrollmentAction(_prev: EnrollState, form: FormData): Promise<EnrollState> {
  const session = await currentSession();
  if (!session) redirect("/ingresar");
  const r = await auth.confirmTotpEnrollment(
    session,
    String(form.get("code") ?? ""),
    await readDeviceCookie(),
    await currentClient(),
  );
  if (!r.ok)
    return { error: "El código no coincide. Revisá que hayas escaneado este código QR y probá de nuevo." };
  return { recoveryCodes: r.recoveryCodes, deviceToken: r.deviceToken };
}

export async function finishEnrollmentAction(form: FormData): Promise<void> {
  const session = await currentSession();
  if (!session?.mfaVerified) redirect("/ingresar");
  const deviceToken = String(form.get("deviceToken") ?? "");
  if (/^[A-Za-z0-9_-]{20,100}$/.test(deviceToken)) await setDeviceCookie(deviceToken);
  redirect(session.user.mustChangePassword ? "/ingresar/cambiar-clave" : "/inicio");
}

export async function changePasswordAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await currentSession();
  if (!session?.mfaVerified) redirect("/ingresar");
  const next = String(form.get("next") ?? "");
  if (next !== String(form.get("confirm") ?? "")) return { error: "Las contraseñas nuevas no coinciden." };
  const r = await auth.changePassword(
    session,
    String(form.get("current") ?? ""),
    next,
    await currentClient(),
  );
  if (!r.ok) return { error: r.message };
  redirect(session.user.mustChangePassword ? "/inicio" : "/cuenta?clave=ok");
}

export async function logoutAction(): Promise<void> {
  const session = await currentSession();
  if (session) await auth.logout(session, await currentClient());
  await clearSessionCookie();
  redirect("/ingresar");
}
