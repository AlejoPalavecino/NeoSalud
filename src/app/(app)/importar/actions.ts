"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePermission } from "@/server/access";
import { currentClient } from "@/server/auth";
import { todayAR } from "@/server/clinical/today";
import { prisma } from "@/server/db/client";
import { commitBatch, createBatch, decideRow, discardBatch } from "@/server/imports/batch";
import { ImportFileError } from "@/server/imports/workbook";

// Acciones de Importar (maqueta viewImportar). Todas exigen «importFiles».

export type UploadState = { error?: string } | undefined;

const uuid = z.uuid();
const known = (e: unknown) =>
  e instanceof ImportFileError || (e instanceof Error && /Lote|Fila|lote|Solo se/.test(e.message))
    ? e.message
    : "No se pudo procesar. Probá de nuevo; si sigue fallando, avisá a sistemas.";

export async function uploadBatchAction(_prev: UploadState, form: FormData): Promise<UploadState> {
  const session = await requirePermission("importFiles");
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Elegí una planilla .xlsx" };
  let id: string;
  try {
    ({ id } = await createBatch(
      prisma,
      { userId: session.user.id, role: session.user.role },
      file.name,
      Buffer.from(await file.arrayBuffer()),
      todayAR(),
      await currentClient(),
    ));
  } catch (e) {
    return { error: known(e) };
  }
  redirect(`/importar?lote=${id}`);
}

export async function decideRowAction(batchId: string, rowId: string, decision: "approved" | "rejected") {
  await requirePermission("importFiles");
  z.enum(["approved", "rejected"]).parse(decision);
  await decideRow(prisma, uuid.parse(batchId), uuid.parse(rowId), decision);
  revalidatePath("/importar");
}

export async function commitBatchAction(batchId: string) {
  const session = await requirePermission("importFiles");
  await commitBatch(
    prisma,
    { userId: session.user.id, role: session.user.role },
    uuid.parse(batchId),
    await currentClient(),
  );
  revalidatePath("/inicio");
  revalidatePath("/ingresos");
  revalidatePath("/hospitalizacion");
  redirect(`/importar?lote=${batchId}`);
}

export async function discardBatchAction(batchId: string) {
  const session = await requirePermission("importFiles");
  await discardBatch(
    prisma,
    { userId: session.user.id, role: session.user.role },
    uuid.parse(batchId),
    await currentClient(),
  );
  redirect("/importar");
}
