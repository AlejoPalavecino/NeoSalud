"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/server/access";
import { currentClient } from "@/server/auth";
import { changeSector } from "@/server/clinical/census";
import { userMessage } from "@/server/clinical/actions-support";
import { prisma } from "@/server/db/client";

export type SectorState = { error?: string; done?: boolean } | undefined;

/** Pase interno de sector (maqueta: «Cambiar de sector»). */
export async function changeSectorAction(_prev: SectorState, form: FormData): Promise<SectorState> {
  const session = await requirePermission("editClinical");
  const code = String(form.get("code") ?? "");
  const sectorId = String(form.get("sectorId") ?? "");
  const reason = String(form.get("reason") ?? "").trim() || null;
  const a = await prisma.admission.findUnique({ where: { code } });
  if (!a) return { error: "Internación inexistente" };
  try {
    await changeSector(
      prisma,
      { userId: session.user.id, role: session.user.role },
      a.id,
      sectorId,
      reason,
      await currentClient(),
    );
  } catch (e) {
    return { error: userMessage(e) };
  }
  revalidatePath(`/pacientes/${code}`, "layout");
  revalidatePath("/inicio");
  return { done: true };
}
