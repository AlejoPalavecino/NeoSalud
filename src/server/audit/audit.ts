import type { Role } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import type { Tx } from "@/server/db/client";
import { sha256 } from "@/server/security/crypto";

export type AuditEntry = {
  userId?: string | null;
  role?: Role | null;
  action: string;
  entity?: string | null;
  entityId?: string | null;
  ip?: string | null;
  diff?: Prisma.InputJsonValue | null;
};

// Serializa las inserciones en la bitácora para que la cadena de hashes sea lineal.
const AUDIT_LOCK = 4_242_001;

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value ?? null);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonical(obj[k])}`)
    .join(",")}}`;
}

export function auditHash(prevHash: string | null, at: Date, entry: AuditEntry): string {
  return sha256(
    canonical({
      prevHash,
      at: at.toISOString(),
      userId: entry.userId ?? null,
      role: entry.role ?? null,
      action: entry.action,
      entity: entry.entity ?? null,
      entityId: entry.entityId ?? null,
      ip: entry.ip ?? null,
      diff: entry.diff ?? null,
    }),
  );
}

/**
 * Agrega una fila a la bitácora. Debe llamarse dentro de la misma transacción que el cambio
 * auditado: si el cambio se revierte, la auditoría también.
 */
export async function writeAudit(tx: Tx, entry: AuditEntry): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${AUDIT_LOCK})`;
  const last = await tx.auditLog.findFirst({ orderBy: { id: "desc" }, select: { hash: true } });
  const at = new Date();
  const prevHash = last?.hash ?? null;
  await tx.auditLog.create({
    data: {
      at,
      userId: entry.userId ?? null,
      role: entry.role ?? null,
      action: entry.action,
      entity: entry.entity ?? null,
      entityId: entry.entityId ?? null,
      ip: entry.ip ?? null,
      diff: entry.diff ?? undefined,
      prevHash,
      hash: auditHash(prevHash, at, entry),
    },
  });
}

/** Recorre la bitácora y devuelve el id de la primera fila alterada, o null si la cadena está íntegra. */
export async function verifyAuditChain(tx: Pick<Tx, "auditLog">): Promise<bigint | null> {
  const rows = await tx.auditLog.findMany({ orderBy: { id: "asc" } });
  let prev: string | null = null;
  for (const r of rows) {
    const expected = auditHash(prev, r.at, {
      userId: r.userId,
      role: r.role,
      action: r.action,
      entity: r.entity,
      entityId: r.entityId,
      ip: r.ip,
      diff: (r.diff ?? null) as Prisma.InputJsonValue | null,
    });
    if (r.prevHash !== prev || r.hash !== expected) return r.id;
    prev = r.hash;
  }
  return null;
}
