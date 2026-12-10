import { ADMISSION_SECTIONS, type FieldValue } from "@/clinical-schema";
import type { ClinicalRecord } from "@/clinical-engine/record";
import { normalizeRecord } from "@/clinical-engine/timelines";
import { TIMELINE_IDS, type TimelineId } from "@/clinical-schema/timelines";
import type { Db, Tx } from "@/server/db/client";

// Arma el registro clínico que consume el motor desde las tablas (ADR-004).

export const META_SECTION = "_meta";
/**
 * Respuestas de preguntas que pasaron a cronología (MEC-B) y no se convirtieron en evento («No»,
 * «Desconocido»…). Las escribe solo la migración; ninguna pantalla las edita (docs/12 D14, D22).
 */
export const PRIOR_SECTION = "_prior";

export type FromReception = { code: string; date: string; keys: string[] };

export type MetaData = {
  diagnoses?: string[];
  dischargeDiagnoses?: string[];
  dxSnomed?: Record<string, string>;
  dxCustom?: Record<string, { term?: string }>;
  indicationProfile?: string | null;
  indicationAddons?: string[];
  /** Datos que vinieron de Recepciones al internar: se muestran leídos y no se editan en la ficha. */
  fromReception?: FromReception;
  neocosurMort?: string | null;
  neocosurHic?: string | null;
  /** Resultado registrado de la calculadora Kaiser oficial (/1000), para comparar con el calculado. */
  kaiserOfficial?: string | null;
  coverage?: { resp?: string | null; nutr?: string | null; iaas?: string | null };
};

export const isoDate = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

/** Fecha en Argentina de un instante (los cambios de nivel guardan fecha y hora). */
export const arDate = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(d);

const include = {
  patient: true,
  sector: true,
  stays: { orderBy: { startAt: "asc" as const } },
  sections: true,
  events: { orderBy: { occurredOn: "asc" as const } },
  // Documento vigente de cada tipo (los enmendados quedan como historial).
  documents: { where: { status: { not: "amended" as const } }, orderBy: { createdAt: "desc" as const } },
};

type AdmissionWithAll = Awaited<ReturnType<typeof fetchAdmissions>>[number];

async function fetchAdmissions(db: Db | Tx, where: object) {
  return db.admission.findMany({ where, include });
}

export function toClinicalRecord(a: AdmissionWithAll): ClinicalRecord {
  const values: Record<string, FieldValue> = {};
  let meta: MetaData = {};
  let prior: Record<string, string> = {};
  for (const s of a.sections) {
    if (s.section.startsWith("_")) {
      if (s.section === META_SECTION) meta = s.data as MetaData;
      if (s.section === PRIOR_SECTION) prior = s.data as Record<string, string>;
      continue;
    }
    Object.assign(values, s.data as Record<string, FieldValue>);
  }
  const birthDate = (values.birthDate as string) || isoDate(a.patient.birthDate);
  const timelines = Object.fromEntries(
    TIMELINE_IDS.map((id) => [id, [] as ReturnType<typeof normalizeRecord>[]]),
  );
  for (const e of a.events)
    if ((TIMELINE_IDS as readonly string[]).includes(e.kind))
      timelines[e.kind]!.push(
        normalizeRecord(
          e.kind as TimelineId,
          { ...(e.data as Record<string, string | number | null>), id: e.id },
          birthDate,
        ),
      );
  return {
    code: a.code,
    fullName: a.patient.fullName,
    sector: a.sectorId,
    sectorName: a.sector?.name ?? null,
    levelHistory: a.stays.map((s, i) => ({
      date: arDate(s.startAt),
      level: s.sectorId,
      from: i ? a.stays[i - 1]!.sectorId : null,
      reason: s.reason,
    })),
    isolation: {
      active: a.isolationActive,
      types: a.isolationTypes,
      reason: a.isolationReason,
      since: isoDate(a.isolationSince),
    },
    status: a.status,
    dischargeDate: isoDate(a.dischargeDate),
    values,
    diagnoses: meta.diagnoses ?? [],
    dischargeDiagnoses: meta.dischargeDiagnoses ?? [],
    dxSnomed: meta.dxSnomed ?? {},
    dxCustom: meta.dxCustom ?? {},
    indicationProfile: meta.indicationProfile ?? null,
    indicationAddons: meta.indicationAddons ?? [],
    neocosurMort: meta.neocosurMort ?? null,
    neocosurHic: meta.neocosurHic ?? null,
    timelines: timelines as unknown as ClinicalRecord["timelines"],
    prior,
    coverage: {
      resp: meta.coverage?.resp ?? null,
      nutr: meta.coverage?.nutr ?? null,
      iaas: meta.coverage?.iaas ?? null,
    },
  };
}

export type LoadedAdmission = { id: string; record: ClinicalRecord; raw: AdmissionWithAll };

export async function loadAdmissions(db: Db | Tx, where: object = {}): Promise<LoadedAdmission[]> {
  const rows = await fetchAdmissions(db, where);
  return rows.map((raw) => ({ id: raw.id, record: toClinicalRecord(raw), raw }));
}

export async function loadAdmission(db: Db | Tx, admissionId: string): Promise<LoadedAdmission | null> {
  return (await loadAdmissions(db, { id: admissionId }))[0] ?? null;
}

/** Sección del esquema a la que pertenece cada clave del ingreso (para repartir datos al guardar). */
export const ADMISSION_SECTION_IDS = ADMISSION_SECTIONS.map((s) => s.id);
