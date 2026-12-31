"use server";

import { requirePermission } from "@/server/access";
import { currentClient } from "@/server/auth";
import { userMessage } from "@/server/clinical/actions-support";
import {
  loadSheet,
  resetSheet,
  saveSheet,
  SheetRuleError,
  type SaveSheetInput,
  type SheetView,
} from "@/server/clinical/indication-sheet";
import { prisma } from "@/server/db/client";

// Hoja de indicaciones editable (docs/17 PED-59). La ve quien ve la ficha; la edita quien firma.

export type SheetResult = { ok: true; sheet: SheetView } | { ok: false; error: string };

const fail = (e: unknown): SheetResult => ({
  ok: false,
  error: e instanceof SheetRuleError ? e.message : userMessage(e),
});

export async function loadSheetAction(code: string): Promise<SheetResult> {
  await requirePermission("viewClinical");
  const sheet = await loadSheet(prisma, code);
  return sheet
    ? { ok: true, sheet }
    : { ok: false, error: "La hoja se arma con la sección «6. INDICACIONES» del ingreso, que falta." };
}

export async function saveSheetAction(code: string, input: SaveSheetInput): Promise<SheetResult> {
  const session = await requirePermission("signDocuments");
  try {
    const actor = { userId: session.user.id, role: session.user.role };
    return { ok: true, sheet: await saveSheet(prisma, actor, code, input, await currentClient()) };
  } catch (e) {
    return fail(e);
  }
}

export async function resetSheetAction(code: string, version: number): Promise<SheetResult> {
  const session = await requirePermission("signDocuments");
  try {
    const actor = { userId: session.user.id, role: session.user.role };
    return { ok: true, sheet: await resetSheet(prisma, actor, code, version, await currentClient()) };
  } catch (e) {
    return fail(e);
  }
}
