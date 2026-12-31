"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/server/access";
import { currentClient } from "@/server/auth";
import { userMessage } from "@/server/clinical/actions-support";
import {
  removeBedPeriod,
  saveFinanciers,
  saveLevelProtocol,
  saveServiceBeds,
  saveSettings,
  saveTemplate,
} from "@/server/config/settings";
import { prisma } from "@/server/db/client";

export type ConfigState = { error?: string; message?: string } | undefined;

function done(message: string): ConfigState {
  revalidatePath("/configuracion");
  return { message };
}

export async function saveSettingsAction(_p: ConfigState, form: FormData): Promise<ConfigState> {
  const s = await requirePermission("manageConfig");
  try {
    await saveSettings(
      prisma,
      { userId: s.user.id, role: s.user.role },
      {
        name: String(form.get("name") ?? ""),
        kaiserVersion: String(form.get("kaiserVersion") ?? "2024") as "2017" | "2024",
        eosIncidence: String(form.get("eosIncidence") ?? ""),
      },
      await currentClient(),
    );
    return done("Datos institucionales guardados.");
  } catch (e) {
    return { error: userMessage(e) };
  }
}

/** Camas operativas desde una fecha (docs/17 PED-66). */
export async function saveBedsAction(_p: ConfigState, form: FormData): Promise<ConfigState> {
  const s = await requirePermission("manageConfig");
  try {
    await saveServiceBeds(
      prisma,
      { userId: s.user.id, role: s.user.role },
      { beds: String(form.get("beds") ?? ""), from: String(form.get("from") ?? "") },
      await currentClient(),
    );
    revalidatePath("/tablero");
    return done("Camas operativas guardadas.");
  } catch (e) {
    return { error: userMessage(e) };
  }
}

/** Quita un cambio de camas cargado por error. */
export async function removeBedsAction(form: FormData): Promise<void> {
  const s = await requirePermission("manageConfig");
  await removeBedPeriod(
    prisma,
    { userId: s.user.id, role: s.user.role },
    String(form.get("from") ?? ""),
    await currentClient(),
  );
  revalidatePath("/tablero");
  revalidatePath("/configuracion");
}

export async function saveProtocolAction(_p: ConfigState, form: FormData): Promise<ConfigState> {
  const s = await requirePermission("manageConfig");
  try {
    await saveLevelProtocol(
      prisma,
      { userId: s.user.id, role: s.user.role },
      String(form.get("levelProtocol") ?? ""),
      await currentClient(),
    );
    return done("Enlace al protocolo guardado.");
  } catch (e) {
    return { error: userMessage(e) };
  }
}

export async function saveFinanciersAction(_p: ConfigState, form: FormData): Promise<ConfigState> {
  const s = await requirePermission("manageConfig");
  try {
    const client = await currentClient();
    for (const kind of ["Obra social", "Prepaga"])
      await saveFinanciers(
        prisma,
        { userId: s.user.id, role: s.user.role },
        kind,
        String(form.get(kind) ?? ""),
        client,
      );
    return done("Listas de financiadores guardadas.");
  } catch (e) {
    return { error: userMessage(e) };
  }
}

export async function saveTemplateAction(_p: ConfigState, form: FormData): Promise<ConfigState> {
  const s = await requirePermission("manageConfig");
  try {
    await saveTemplate(
      prisma,
      { userId: s.user.id, role: s.user.role },
      {
        id: String(form.get("id") ?? "") || undefined,
        name: String(form.get("name") ?? ""),
        text: String(form.get("text") ?? ""),
        active: form.get("active") === "on",
      },
      await currentClient(),
    );
    return done("Plantilla guardada.");
  } catch (e) {
    return { error: userMessage(e) };
  }
}
