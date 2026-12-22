import { verifyAuditChain } from "@/server/audit/audit";
import type { Db } from "@/server/db/client";
import { sha256 } from "@/server/security/crypto";

/** Control de una base restaurada: que tenga contenido y que la bitácora y las firmas estén íntegras. */
export async function verifyDatabase(db: Db) {
  const [users, admissions, auditRows, last, brokenAuditId, signed] = await Promise.all([
    db.user.count(),
    db.admission.count(),
    db.auditLog.count(),
    db.auditLog.findFirst({ orderBy: { id: "desc" }, select: { at: true } }),
    verifyAuditChain(db),
    db.clinicalDocument.findMany({
      where: { status: { in: ["validated", "amended"] } },
      select: { id: true, body: true, contentSha256: true },
    }),
  ]);
  const problems: string[] = [];
  if (!users) problems.push("no hay usuarios");
  if (!auditRows) problems.push("la bitácora está vacía");
  if (brokenAuditId !== null) problems.push(`bitácora alterada desde la fila ${brokenAuditId}`);
  for (const d of signed)
    if (d.contentSha256 !== sha256(d.body)) problems.push(`el documento ${d.id} no coincide con su huella`);
  return {
    users,
    admissions,
    auditRows,
    signedDocuments: signed.length,
    lastAudit: last?.at ?? null,
    problems,
  };
}
