"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission, type Permission, type Role } from "@/server/access";
import {
  AdminRuleError,
  createUser,
  resetPassword,
  resetTwoFactor,
  setRolePermission,
  setUserActive,
  updateUser,
} from "@/server/admin/users";
import { currentClient } from "@/server/auth";
import { prisma } from "@/server/db/client";

export type AdminState =
  { error?: string; message?: string; temporaryPassword?: string; forUser?: string } | undefined;

function message(e: unknown) {
  if (e instanceof AdminRuleError) return e.message;
  if (e instanceof z.ZodError) return e.issues.map((i) => i.message).join(" · ");
  return "No se pudo completar la acción.";
}

async function context(s: Awaited<ReturnType<typeof requirePermission>>) {
  return { actor: { userId: s.user.id, role: s.user.role }, client: await currentClient() };
}

export async function saveUserAction(_prev: AdminState, form: FormData): Promise<AdminState> {
  const { actor: a, client } = await context(await requirePermission("manageUsers"));
  const id = String(form.get("id") ?? "");
  const input = {
    fullName: String(form.get("fullName") ?? ""),
    role: String(form.get("role") ?? "") as Role,
    license: String(form.get("license") ?? ""),
  };
  try {
    if (id) {
      await updateUser(prisma, a, id, input, client);
      revalidatePath("/administracion");
      return { message: `Usuario actualizado: ${input.fullName.trim()}.` };
    }
    const r = await createUser(prisma, a, { ...input, username: String(form.get("username") ?? "") }, client);
    revalidatePath("/administracion");
    return {
      message: `Usuario dado de alta: ${r.user.fullName}.`,
      temporaryPassword: r.temporaryPassword,
      forUser: r.user.username,
    };
  } catch (e) {
    return { error: message(e) };
  }
}

export async function userCommandAction(_prev: AdminState, form: FormData): Promise<AdminState> {
  const { actor: a, client } = await context(await requirePermission("manageUsers"));
  const id = String(form.get("id") ?? "");
  const cmd = String(form.get("cmd") ?? "");
  const u = await prisma.user.findUnique({ where: { id } });
  if (!u) return { error: "Usuario inexistente." };
  try {
    if (cmd === "deactivate" || cmd === "reactivate") {
      await setUserActive(prisma, a, id, cmd === "reactivate", client);
      revalidatePath("/administracion");
      return { message: cmd === "reactivate" ? `${u.fullName} reactivado.` : `${u.fullName} desactivado.` };
    }
    if (cmd === "password") {
      const pw = await resetPassword(prisma, a, id, client);
      return {
        message: `Contraseña temporal para ${u.fullName}.`,
        temporaryPassword: pw,
        forUser: u.username,
      };
    }
    if (cmd === "totp") {
      await resetTwoFactor(prisma, a, id, client);
      revalidatePath("/administracion");
      return { message: `2FA reiniciado: ${u.fullName} configura uno nuevo en su próximo ingreso.` };
    }
  } catch (e) {
    return { error: message(e) };
  }
  return { error: "Acción desconocida." };
}

export async function permissionAction(form: FormData): Promise<void> {
  const { actor: a, client } = await context(await requirePermission("manageUsers"));
  await setRolePermission(
    prisma,
    a,
    String(form.get("role")) as Role,
    String(form.get("permission")) as Permission,
    form.get("granted") === "on",
    client,
  );
  revalidatePath("/administracion");
}
