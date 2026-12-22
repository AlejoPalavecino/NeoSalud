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
  /** Bloque de «Respiratorio» elegido a mano (docs/13 D25). */
  indicationRespBlock?: string | null;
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

/** Fecha y hora en Argentina («AAAA-MM-DD HH:MM»), como se muestra la firma en los documentos. */
export const arDateTime = (d: Date) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}`;
};

export function toClinicalRecord(
  a: AdmissionWithAll,
  signerNames: ReadonlyMap<string, string> = new Map(),
): ClinicalRecord {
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
    indicationRespBlock: meta.indicationRespBlock ?? null,
    neocosurMort: meta.neocosurMort ?? null,
    neocosurHic: meta.neocosurHic ?? null,
    timelines: timelines as unknown as ClinicalRecord["timelines"],
    prior,
    // Ingreso firmado vigente: el punto 3 de la epicrisis copia su texto (docs/12 PED-17).
    signedAdmission: (() => {
      const doc = a.documents.find((d) => d.kind === "admission" && d.status === "validated");
      if (!doc) return undefined;
      return {
        text: doc.body,
        signedBy: doc.validatedById ? (signerNames.get(doc.validatedById) ?? null) : null,
        signedAt: doc.validatedAt ? arDateTime(doc.validatedAt) : null,
      };
    })(),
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
  // Nombres de quienes firmaron los ingresos vigentes, en una sola consulta.
  const signerIds = [
    ...new Set(
      rows.flatMap((r) =>
        r.documents
          .filter((d) => d.kind === "admission" && d.status === "validated" && d.validatedById)
          .map((d) => d.validatedById!),
      ),
    ),
  ];
  const signers = signerIds.length
    ? await db.user.findMany({ where: { id: { in: signerIds } }, select: { id: true, fullName: true } })
    : [];
  const names = new Map(signers.map((u) => [u.id, u.fullName]));
  return rows.map((raw) => ({ id: raw.id, record: toClinicalRecord(raw, names), raw }));
}

export async function loadAdmission(db: Db | Tx, admissionId: string): Promise<LoadedAdmission | null> {
  return (await loadAdmissions(db, { id: admissionId }))[0] ?? null;
}

/** Sección del esquema a la que pertenece cada clave del ingreso (para repartir datos al guardar). */
export const ADMISSION_SECTION_IDS = ADMISSION_SECTIONS.map((s) => s.id);

/** Tipo de cada estudio neurológico: de ahí sale si corresponde preguntar la dilatación ventricular. */
export async function neuroStudies(tx: Tx, admissionId: string): Promise<{ type: unknown }[]> {
  const rows = await tx.clinicalEvent.findMany({
    where: { admissionId, kind: "neuroimg" },
    select: { data: true },
  });
  return rows.map((r) => ({ type: (r.data as Record<string, unknown> | null)?.type }));
}
