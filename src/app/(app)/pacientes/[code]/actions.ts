"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/server/access";
import { currentClient } from "@/server/auth";
import { changeCareLevel, setIsolation } from "@/server/clinical/census";
import { userMessage } from "@/server/clinical/actions-support";
import { prisma } from "@/server/db/client";

export type CareState = { error?: string; done?: boolean; message?: string } | undefined;

function refresh(code: string) {
  revalidatePath(`/pacientes/${code}`, "layout");
  revalidatePath("/inicio");
  // También se cambia desde la cabecera de Hospitalización y epicrisis (docs/13 PED-31).
  revalidatePath("/hospitalizacion");
}

/** Cambio de nivel de cuidados con fecha y motivo (maqueta: «Cambiar nivel de cuidados»). */
export async function changeCareLevelAction(_prev: CareState, form: FormData): Promise<CareState> {
  const session = await requirePermission("editClinical");
  const code = String(form.get("code") ?? "");
  const a = await prisma.admission.findUnique({ where: { code } });
  if (!a) return { error: "Internación inexistente" };
  try {
    const { kind } = await changeCareLevel(
      prisma,
      { userId: session.user.id, role: session.user.role },
      a.id,
      {
        level: String(form.get("level") ?? ""),
        date: String(form.get("date") ?? ""),
        reason: String(form.get("reason") ?? ""),
      },
      await currentClient(),
    );
    refresh(code);
    return { done: true, message: `${kind} registrada.` };
  } catch (e) {
    return { error: userMessage(e) };
  }
}

/** Indicar, editar o suspender el aislamiento (maqueta: «Indicar aislamiento»). */
export async function setIsolationAction(_prev: CareState, form: FormData): Promise<CareState> {
  const session = await requirePermission("editClinical");
  const code = String(form.get("code") ?? "");
  const a = await prisma.admission.findUnique({ where: { code } });
  if (!a) return { error: "Internación inexistente" };
  const active = form.get("active") === "on";
  try {
    await setIsolation(
      prisma,
      { userId: session.user.id, role: session.user.role },
      a.id,
      active
        ? {
            active: true,
            types: form.getAll("types").map(String) as "Contacto"[],
            reason: String(form.get("reason") ?? ""),
            since: String(form.get("since") ?? ""),
          }
        : { active: false },
      await currentClient(),
    );
    refresh(code);
    return { done: true, message: active ? "Aislamiento registrado." : "Aislamiento suspendido." };
  } catch (e) {
    return { error: userMessage(e) };
  }
}
