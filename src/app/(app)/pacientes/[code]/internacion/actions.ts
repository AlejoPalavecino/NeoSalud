"use server";

import { revalidatePath } from "next/cache";
import { TIMELINE_IDS, type TimelineId } from "@/clinical-schema/timelines";
import { requirePermission } from "@/server/access";
import { currentClient } from "@/server/auth";
import { userMessage } from "@/server/clinical/actions-support";
import { VersionConflictError } from "@/server/clinical/census";
import type { SeriesData } from "@/clinical-engine/series";
import { deleteEvent, EventRuleError, saveEvent, saveSeriesRow } from "@/server/clinical/events";
import { prisma } from "@/server/db/client";

// Cronologías de la internación: alta, edición y eliminación de registros.

export type EventResult = { ok: true } | { ok: false; error: string; conflict?: boolean };

function failure(e: unknown): EventResult {
  if (e instanceof EventRuleError) return { ok: false, error: e.message };
  return { ok: false, conflict: e instanceof VersionConflictError, error: userMessage(e) };
}

export async function saveEventAction(
  code: string,
  kind: TimelineId,
  input: Record<string, string>,
  target: { id: string; version: number } | null,
): Promise<EventResult> {
  const session = await requirePermission("editClinical");
  if (!(TIMELINE_IDS as readonly string[]).includes(kind))
    return { ok: false, error: "Cronología inexistente" };
  const a = await prisma.admission.findUnique({ where: { code } });
  if (!a) return { ok: false, error: "Internación inexistente" };
  try {
    await saveEvent(
      prisma,
      { userId: session.user.id, role: session.user.role },
      a.id,
      kind,
      input,
      target,
      await currentClient(),
    );
  } catch (e) {
    return failure(e);
  }
  revalidatePath(`/pacientes/${code}`, "layout");
  revalidatePath("/hospitalizacion");
  revalidatePath("/inicio");
  return { ok: true };
}

export async function deleteEventAction(code: string, eventId: string): Promise<EventResult> {
  const session = await requirePermission("editClinical");
  const a = await prisma.admission.findUnique({ where: { code } });
  if (!a) return { ok: false, error: "Internación inexistente" };
  try {
    await deleteEvent(
      prisma,
      { userId: session.user.id, role: session.user.role },
      a.id,
      eventId,
      await currentClient(),
    );
  } catch (e) {
    return failure(e);
  }
  revalidatePath(`/pacientes/${code}`, "layout");
  revalidatePath("/hospitalizacion");
  revalidatePath("/inicio");
  return { ok: true };
}

export type SeriesResult =
  { ok: true; version: number; data: SeriesData } | { ok: false; error: string; conflict?: boolean };

/** Guarda un control (una fila) de la evaluación nutricional o de los exámenes quincenales. */
export async function saveSeriesAction(
  code: string,
  which: "growth" | "labs",
  rowId: string,
  input: Record<string, string>,
  version: number,
): Promise<SeriesResult> {
  const session = await requirePermission("editClinical");
  if (which !== "growth" && which !== "labs") return { ok: false, error: "Tabla inexistente" };
  const a = await prisma.admission.findUnique({ where: { code } });
  if (!a) return { ok: false, error: "Internación inexistente" };
  try {
    const r = await saveSeriesRow(
      prisma,
      { userId: session.user.id, role: session.user.role },
      a.id,
      which,
      rowId,
      input,
      version,
      await currentClient(),
    );
    revalidatePath("/hospitalizacion");
    return { ok: true, version: r.version, data: r.data };
  } catch (e) {
    const f = failure(e);
    return f.ok ? { ok: false, error: "No se pudo guardar" } : f;
  }
}
