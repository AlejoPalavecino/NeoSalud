"use server";

import { revalidatePath } from "next/cache";
import { requireUser, auth, currentClient } from "@/server/auth";

/** Cierra una de las sesiones abiertas del propio usuario. */
export async function revokeSessionAction(form: FormData): Promise<void> {
  const session = await requireUser();
  const id = String(form.get("sessionId") ?? "");
  if (/^[0-9a-f]{64}$/.test(id) && id !== session.id)
    await auth.revokeSession(session, id, await currentClient());
  revalidatePath("/cuenta");
}

/** Cierra todas las sesiones del propio usuario salvo la actual. */
export async function revokeOtherSessionsAction(): Promise<void> {
  const session = await requireUser();
  await auth.revokeOtherSessions(session, await currentClient());
  revalidatePath("/cuenta");
}
