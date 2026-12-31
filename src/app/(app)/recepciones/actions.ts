"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/server/access";
import { currentClient } from "@/server/auth";
import { userMessage } from "@/server/clinical/actions-support";
import { prisma } from "@/server/db/client";
import {
  admitFromReception,
  createReception,
  saveStatus28,
  type ReceptionInput,
} from "@/server/receptions/service";

export type ReceptionState = { error?: string; created?: { code: string; discarded: string[] } } | undefined;

/** Alta en el libro de recepción (maqueta rec-save). Fecha de nacimiento y destino son obligatorios. */
export async function createReceptionAction(_prev: ReceptionState, form: FormData): Promise<ReceptionState> {
  const session = await requirePermission("createPatient");
  let input: ReceptionInput;
  try {
    input = JSON.parse(String(form.get("payload") ?? "{}")) as ReceptionInput;
  } catch {
    return { error: "No se pudo leer el formulario. Probá de nuevo." };
  }
  try {
    const r = await createReception(
      prisma,
      { userId: session.user.id, role: session.user.role },
      input,
      await currentClient(),
    );
    revalidatePath("/recepciones");
    return { created: { code: r.code, discarded: r.discarded } };
  } catch (e) {
    return { error: userMessage(e) };
  }
}

export type AdmitState = { error?: string } | undefined;

/** «Internar»: crea la internación con los datos de la recepción y abre la ficha de ingreso. */
export async function admitFromReceptionAction(_prev: AdmitState, form: FormData): Promise<AdmitState> {
  const session = await requirePermission("createPatient");
  let code: string;
  try {
    ({ code } = await admitFromReception(
      prisma,
      { userId: session.user.id, role: session.user.role },
      String(form.get("id") ?? ""),
      await currentClient(),
    ));
  } catch (e) {
    return { error: userMessage(e) };
  }
  revalidatePath("/recepciones");
  revalidatePath("/inicio");
  revalidatePath("/ingresos");
  redirect(`/pacientes/${code}/ingreso`);
}

export type Status28State = { error?: string; saved?: true } | undefined;

/** Estado del recién nacido a los 28 días, para la mortalidad neonatal (docs/17 PED-66). */
export async function saveStatus28Action(_prev: Status28State, form: FormData): Promise<Status28State> {
  const session = await requirePermission("createPatient");
  try {
    await saveStatus28(
      prisma,
      { userId: session.user.id, role: session.user.role },
      String(form.get("id") ?? ""),
      { state: String(form.get("state") ?? ""), deathDate: String(form.get("deathDate") ?? "") },
      await currentClient(),
    );
  } catch (e) {
    return { error: userMessage(e) };
  }
  revalidatePath("/recepciones");
  revalidatePath("/tablero");
  return { saved: true };
}
