import type { Snapshot } from "@/clinical-engine/drafts";
import { buildExportTable } from "@/clinical-engine/export-table";
import { debtRows, masterRow } from "@/clinical-engine/export-rows";
import { computeStatistics } from "@/clinical-engine/statistics";
import { SERIES_SECTION } from "@/server/clinical/events";
import { loadAdmissions } from "@/server/clinical/record";
import { getSettings } from "@/server/config/settings";
import type { Db } from "@/server/db/client";
import { pseudonym } from "./pseudonym";

// Datos de todas las exportaciones, calculados una vez con el motor a la fecha de hoy.

export async function exportDataset(db: Db, today: string) {
  const [all, settings] = await Promise.all([loadAdmissions(db), getSettings(db)]);
  const records = all.map((a) => a.record);
  const admissionSnap = (a: (typeof all)[number]) =>
    (a.raw.documents.find((d) => d.kind === "admission")?.snapshot as Snapshot | null | undefined) ?? null;
  return {
    institution: settings.name,
    today,
    all,
    records,
    stats: computeStatistics(records, {}, today),
    master: records.map((r) => masterRow(r, today)),
    table: buildExportTable(records, { asOf: today }),
    pseudoTable: buildExportTable(records, { anon: true, asOf: today, pseudonym: (r) => pseudonym(r.code) }),
    debt: all.flatMap((a) => debtRows(a.record, admissionSnap(a))),
  };
}
export type ExportDataset = Awaited<ReturnType<typeof exportDataset>>;

/** Base maestra identificada (PED-05): una columna por variable del esquema más las derivadas. */
export const masterHeader = (d: ExportDataset) => d.table.headers.map(([key]) => key);
export const masterCells = (d: ExportDataset) => d.table.rows;

/** CSV pseudonimizado: mismas variables clínicas, sin nombre, HC ni DNI y con fechas a mes/año; código estable por HMAC. */
export const pseudoHeader = (d: ExportDataset) => d.pseudoTable.headers.map(([key]) => key);
export const pseudoCells = (d: ExportDataset) => d.pseudoTable.rows;

/** JSON completo del servicio: fichas, cronologías, tablas seriadas y documentos. */
export function fullJson(d: ExportDataset, exportedBy: string) {
  return {
    institution: d.institution,
    exportedAt: new Date().toISOString(),
    exportedBy,
    referenceDate: d.today,
    patients: d.all.map(({ record, raw }) => ({
      ...record,
      series: raw.sections.find((s) => s.section === SERIES_SECTION)?.data ?? {},
      documents: raw.documents.map((doc) => ({
        kind: doc.kind,
        status: doc.status,
        body: doc.body,
        validatedAt: doc.validatedAt,
        contentSha256: doc.contentSha256,
      })),
    })),
  };
}
