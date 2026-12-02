"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/server/access";
import { currentClient } from "@/server/auth";
import { createQuickAdmission } from "@/server/clinical/census";
import { userMessage } from "@/server/clinical/actions-support";
import { prisma } from "@/server/db/client";

export type QuickState = { error?: string; created?: { code: string; fullName: string } } | undefined;

/** Ingreso rápido (maqueta viewIngresos). Solo el nombre es obligatorio. */
export async function quickAdmissionAction(_prev: QuickState, form: FormData): Promise<QuickState> {
  const session = await requirePermission("createPatient");
  const get = (k: string) => String(form.get(k) ?? "");
  const input = {
    fullName: get("fullName"),
    sex: get("sex") as "F" | "M" | "I" | "",
    hc: get("hc"),
    motherName: get("motherName"),
    birthDate: get("birthDate"),
    admitDate: get("admitDate"),
    sectorId: get("sectorId"),
    gaWeeks: get("gaWeeks"),
    gaDays: get("gaDays"),
    birthWeight: get("birthWeight"),
  };
  let code: string;
  try {
    ({ code } = await createQuickAdmission(
      prisma,
      { userId: session.user.id, role: session.user.role },
      input,
      await currentClient(),
    ));
  } catch (e) {
    return { error: userMessage(e) };
  }
  revalidatePath("/inicio");
  revalidatePath("/ingresos");
  if (form.get("after") === "ficha") redirect(`/pacientes/${code}/ingreso`);
  return { created: { code, fullName: input.fullName.trim() } };
}
