"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/server/access";
import { currentClient } from "@/server/auth";
import { userMessage } from "@/server/clinical/actions-support";
import { saveFinanciers, saveSectorCapacity, saveSettings, saveTemplate } from "@/server/config/settings";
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

export async function saveSectorsAction(_p: ConfigState, form: FormData): Promise<ConfigState> {
  const s = await requirePermission("manageConfig");
  try {
    const client = await currentClient();
    for (const [k, v] of form.entries())
      if (k.startsWith("cap:"))
        await saveSectorCapacity(
          prisma,
          { userId: s.user.id, role: s.user.role },
          k.slice(4),
          Number(v),
          client,
        );
    return done("Cunas de los niveles de cuidado guardadas.");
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
