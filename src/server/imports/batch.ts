import { FIELD_BY_KEY, type FieldValue } from "@/clinical-schema";
import { writeAudit } from "@/server/audit/audit";
import type { Client } from "@/server/auth/service";
import { createQuickAdmission, saveSection, type Actor } from "@/server/clinical/census";
import { loadAdmissions } from "@/server/clinical/record";
import type { Db } from "@/server/db/client";
import {
  analyzeRows,
  type AnalyzedRow,
  type Change,
  type ExistingAdmission,
  type Issue,
  type RowData,
  type RowKind,
} from "./analyze";
import { readImportFile } from "./workbook";

// Lote de importación (maqueta viewImportar): subir → bandeja de revisión → confirmar o descartar.
// Nada toca la ficha hasta confirmar; cada alta pasa por el ingreso rápido y cada actualización por
// saveSection (validar → podar ramas → guardar con versión → auditar). La autorización la hace quien
// llama (Server Action con requirePermission("importFiles")).

export type Decision = "pending" | "approved" | "rejected";
export type BatchRow = Omit<AnalyzedRow, "data" | "changes" | "issues"> & {
  id: string;
  data: RowData;
  changes: Change[];
  issues: Issue[];
  decision: Decision;
  resultCode: string | null;
};
export type Batch = {
  id: string;
  fileName: string;
  status: "pending" | "committed" | "discarded";
  createdAt: Date;
  closedAt: Date | null;
  rows: BatchRow[];
};

const APPROVABLE: readonly RowKind[] = ["create", "update"];

/** Internaciones existentes por HC: la más reciente de cada paciente. */
export async function findExisting(db: Db, hcs: string[]): Promise<Map<string, ExistingAdmission[]>> {
  const out = new Map<string, ExistingAdmission[]>();
  if (!hcs.length) return out;
  const patients = await db.patient.findMany({ where: { hc: { in: hcs } }, select: { id: true, hc: true } });
  if (!patients.length) return out;
  const loaded = await loadAdmissions(db, { patientId: { in: patients.map((p) => p.id) } });
  for (const p of patients) {
    const latest = loaded
      .filter((a) => a.raw.patientId === p.id)
      .sort((a, b) => b.raw.createdAt.getTime() - a.raw.createdAt.getTime())[0];
    if (!latest) continue;
    const list = out.get(p.hc!) ?? [];
    list.push({
      patientId: p.id,
      admissionId: latest.id,
      code: latest.record.code,
      fullName: latest.record.fullName,
      sectorId: latest.raw.sectorId,
      sectorName: latest.raw.sector?.name ?? null,
      active: latest.record.status === "hospitalizado" || latest.record.status === "ingreso_incompleto",
      values: latest.record.values,
    });
    out.set(p.hc!, list);
  }
  return out;
}

export async function createBatch(
  db: Db,
  actor: Actor,
  fileName: string,
  file: Buffer | Uint8Array,
  today: string,
  client: Client,
): Promise<{ id: string; ignoredColumns: string[] }> {
  const { rows, ignoredColumns } = await readImportFile(file, fileName);
  const hcs = [...new Set(rows.map((r) => String(r.cells.hc ?? "").trim()).filter(Boolean))];
  const [existing, sectors] = await Promise.all([
    findExisting(db, hcs),
    db.sector.findMany({ where: { active: true }, select: { id: true, name: true } }),
  ]);
  const analyzed = analyzeRows(rows, existing, sectors, today);
  if (ignoredColumns.length)
    analyzed[0]?.issues.push({
      level: "warning",
      text: `Columnas ignoradas (no están en la plantilla): ${ignoredColumns.join(", ")}`,
    });
  const counts = Object.fromEntries(
    (["create", "update", "unchanged", "blocked", "error"] as const).map((k) => [
      k,
      analyzed.filter((r) => r.kind === k).length,
    ]),
  );
  return db.$transaction(async (tx) => {
    const batch = await tx.importBatch.create({ data: { fileName, createdById: actor.userId } });
    await tx.importRow.createMany({
      data: analyzed.map((r) => ({
        batchId: batch.id,
        rowNumber: r.rowNumber,
        kind: r.kind,
        data: r.data,
        changes: r.changes,
        issues: r.issues,
        targetId: r.targetId,
        decision: r.kind === "blocked" || r.kind === "error" ? "rejected" : "pending",
      })),
    });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "import.batch_uploaded",
      entity: "import_batch",
      entityId: batch.id,
      ip: client.ip,
      diff: { fileName, rows: analyzed.length, ...counts },
    });
    return { id: batch.id, ignoredColumns };
  });
}

export async function loadBatch(db: Db, id: string): Promise<Batch | null> {
  const b = await db.importBatch.findUnique({
    where: { id },
    include: { rows: { orderBy: { rowNumber: "asc" } } },
  });
  if (!b) return null;
  return {
    id: b.id,
    fileName: b.fileName,
    status: b.status as Batch["status"],
    createdAt: b.createdAt,
    closedAt: b.closedAt,
    rows: b.rows.map((r) => ({
      id: r.id,
      rowNumber: r.rowNumber,
      kind: r.kind as RowKind,
      data: r.data as RowData,
      changes: r.changes as Change[],
      issues: r.issues as Issue[],
      targetId: r.targetId,
      decision: r.decision as Decision,
      resultCode: r.resultCode,
    })),
  };
}

/** Lotes en revisión (los más recientes primero), con cuántas filas tienen. */
export async function pendingBatches(db: Db) {
  const list = await db.importBatch.findMany({
    where: { status: "pending" },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { rows: true } } },
    take: 20,
  });
  return list.map((b) => ({ id: b.id, fileName: b.fileName, createdAt: b.createdAt, rows: b._count.rows }));
}

async function pendingBatchOrThrow(db: Db, id: string) {
  const b = await db.importBatch.findUnique({ where: { id } });
  if (!b) throw new Error("Lote inexistente");
  if (b.status !== "pending") throw new Error("Solo se modifica un lote en revisión: este ya se cerró");
  return b;
}

/** Aprobar o rechazar una fila. Las bloqueadas, con error o sin cambios no se aprueban. */
export async function decideRow(db: Db, batchId: string, rowId: string, decision: Decision) {
  await pendingBatchOrThrow(db, batchId);
  const row = await db.importRow.findFirst({ where: { id: rowId, batchId } });
  if (!row) throw new Error("Fila inexistente");
  if (decision === "approved" && !APPROVABLE.includes(row.kind as RowKind))
    throw new Error("Solo se aprueban altas nuevas y actualizaciones verificadas");
  await db.importRow.update({ where: { id: rowId }, data: { decision } });
}

/** Descarta el lote: se borran las filas leídas (no quedan datos de la planilla) y se audita. */
export async function discardBatch(db: Db, actor: Actor, batchId: string, client: Client) {
  const b = await pendingBatchOrThrow(db, batchId);
  await db.$transaction(async (tx) => {
    const rows = await tx.importRow.deleteMany({ where: { batchId } });
    await tx.importBatch.update({
      where: { id: batchId },
      data: { status: "discarded", closedAt: new Date() },
    });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "import.batch_discarded",
      entity: "import_batch",
      entityId: batchId,
      ip: client.ip,
      diff: { fileName: b.fileName, rows: rows.count },
    });
  });
}

const same = (a: FieldValue | undefined, b: FieldValue | undefined) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

class RowFailure extends Error {}

/** Aplica una actualización aprobada si la ficha sigue como estaba al revisar. */
async function applyUpdate(db: Db, actor: Actor, row: BatchRow, client: Client): Promise<string> {
  const current = (await loadAdmissions(db, { id: row.targetId! }))[0];
  if (!current) throw new RowFailure("La internación ya no existe");
  const v = current.record.values;
  if (!same(v.sex, row.data.values.sex) || !same(v.birthDate, row.data.values.birthDate))
    throw new RowFailure("Bloqueo 3-ID: los identificadores de la ficha cambiaron desde la revisión");
  const stale = row.changes.filter((c) => !same(v[c.key], c.current));
  if (stale.length)
    throw new RowFailure(
      `La ficha cambió desde la revisión (${stale.map((c) => c.label).join(", ")}): volvé a subir la planilla`,
    );
  const bySection = new Map<string, Change[]>();
  for (const c of row.changes) {
    const sectionId = FIELD_BY_KEY.get(c.key)!.sectionId;
    bySection.set(sectionId, [...(bySection.get(sectionId) ?? []), c]);
  }
  for (const [sectionId, changes] of bySection) {
    // Se vuelve a leer: guardar una sección puede reescribir otras (poda de ramas, reparto por sección).
    const s = await db.recordSection.findUnique({
      where: { admissionId_section: { admissionId: current.id, section: sectionId } },
    });
    const data: Record<string, unknown> = { ...((s?.data as Record<string, unknown>) ?? {}) };
    for (const c of changes) data[c.key] = c.proposed;
    await saveSection(db, actor, current.id, sectionId, data, s?.version ?? 0, client);
  }
  return current.record.code;
}

/**
 * Confirma el lote: aplica las filas aprobadas. Cada fila es su propia transacción; si una falla
 * (la ficha cambió, la HC apareció mientras tanto) queda anotada y las demás siguen.
 */
export async function commitBatch(
  db: Db,
  actor: Actor,
  batchId: string,
  client: Client,
  now: Date = new Date(),
) {
  // Se reclama el lote de forma atómica para que no se confirme dos veces.
  const { count } = await db.importBatch.updateMany({
    where: { id: batchId, status: "pending" },
    data: { status: "committed", closedAt: now },
  });
  if (!count) throw new Error("Solo se confirma un lote en revisión: este ya se cerró");
  const batch = (await loadBatch(db, batchId))!;
  const approved = batch.rows.filter((r) => r.decision === "approved" && APPROVABLE.includes(r.kind));
  const created: string[] = [];
  const updated: string[] = [];
  let failed = 0;
  for (const row of approved) {
    let code: string;
    try {
      if (row.kind === "create") {
        const hc = row.data.values.hc as string;
        if (await db.patient.findFirst({ where: { hc } }))
          throw new RowFailure(`La HC ${hc} se cargó mientras tanto: volvé a subir la planilla`);
        const v = row.data.values;
        ({ code } = await createQuickAdmission(
          db,
          actor,
          {
            fullName: row.data.fullName ?? "",
            sex: v.sex as "F" | "M" | "I",
            hc,
            motherName: (v.motherName as string) ?? null,
            birthDate: (v.birthDate as string) ?? null,
            admitDate: (v.admitDate as string) ?? null,
            sectorId: row.data.sectorId,
            gaWeeks: (v.gaWeeks as number) ?? null,
            gaDays: (v.gaDays as number) ?? null,
            birthWeight: (v.birthWeight as number) ?? null,
          },
          client,
          now,
        ));
        // Lo que el ingreso rápido no recibe (temperatura, edad materna) se guarda por sección.
        const rest = Object.keys(v).filter(
          (k) =>
            ![
              "hc",
              "sex",
              "motherName",
              "birthDate",
              "admitDate",
              "gaWeeks",
              "gaDays",
              "birthWeight",
            ].includes(k),
        );
        created.push(code);
        if (rest.length) {
          const adm = await db.admission.findUniqueOrThrow({ where: { code } });
          try {
            await applyUpdate(
              db,
              actor,
              {
                ...row,
                targetId: adm.id,
                changes: rest.map((k) => ({
                  key: k,
                  label: FIELD_BY_KEY.get(k)?.label ?? k,
                  current: null,
                  proposed: v[k]!,
                })),
              },
              client,
            );
          } catch {
            await db.importRow.update({
              where: { id: row.id },
              data: {
                issues: [
                  ...row.issues,
                  {
                    level: "warning",
                    text: `Ingreso ${code} creado, pero no se pudieron guardar: ${rest.join(", ")}`,
                  },
                ],
              },
            });
          }
        }
      } else {
        code = await applyUpdate(db, actor, row, client);
        updated.push(code);
      }
      await db.importRow.update({ where: { id: row.id }, data: { resultCode: code } });
    } catch (e) {
      failed++;
      const text =
        e instanceof RowFailure || (e instanceof Error && /inexistente|inactivo|versión/.test(e.message))
          ? e.message
          : "No se pudo aplicar la fila";
      await db.importRow.update({
        where: { id: row.id },
        data: { issues: [...row.issues, { level: "error", text: `Al confirmar: ${text}` }] },
      });
    }
  }
  await db.$transaction((tx) =>
    writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "import.batch_committed",
      entity: "import_batch",
      entityId: batchId,
      ip: client.ip,
      diff: {
        fileName: batch.fileName,
        approved: approved.length,
        rejected: batch.rows.length - approved.length,
        created,
        updated,
        failed,
      },
    }),
  );
  return { created: created.length, updated: updated.length, failed };
}
