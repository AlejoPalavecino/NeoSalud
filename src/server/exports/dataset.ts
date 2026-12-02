import type { Snapshot } from "@/clinical-engine/drafts";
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
    debt: all.flatMap((a) => debtRows(a.record, admissionSnap(a))),
  };
}
export type ExportDataset = Awaited<ReturnType<typeof exportDataset>>;

/** Base maestra identificada (maqueta btn-exp-master, más INTERGROWTH-21st). */
export const MASTER_HEADER = [
  "id",
  "hc",
  "nombre",
  "sexo",
  "eg_sem",
  "eg_dias",
  "peso_g",
  "fenton",
  "intergrowth",
  "trastorno_hipertensivo_embarazo",
  "dias_o2",
  "dbp_jensen",
  "dias_cateter",
  "estado",
];
export function masterCells(d: ExportDataset) {
  return d.master.map((r) => [
    r.code,
    r.hc,
    r.fullName,
    r.sex,
    r.gaWeeks,
    r.gaDays,
    r.birthWeight,
    r.fenton,
    r.intergrowth,
    r.hypertensive,
    r.o2Days,
    r.dbpJensen,
    r.catheterDays,
    r.status,
  ]);
}

/** CSV pseudonimizado (maqueta btn-exp-anon): sin nombre, HC ni DNI; código estable por HMAC. */
export const PSEUDO_HEADER = [
  "codigo_seudonimo",
  "sexo",
  "eg_sem",
  "eg_dias",
  "peso_g",
  "dbp_jensen",
  "estado",
];
export function pseudoCells(d: ExportDataset) {
  return d.master.map((r) => [
    pseudonym(r.code),
    r.sex,
    r.gaWeeks,
    r.gaDays,
    r.birthWeight,
    r.dbpJensen,
    r.status,
  ]);
}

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
