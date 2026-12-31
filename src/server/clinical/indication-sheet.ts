import { z } from "zod";
import { indicationsSection } from "@/clinical-engine/drafts";
import { fmtDate } from "@/clinical-engine/format";
import { HOURS } from "@/clinical-engine/indication-grid";
import {
  admissionDiagnoses,
  SHEET_BLOCKS,
  sheetChanges,
  sheetFromSection,
  type BlockId,
  type SheetBlock,
  type SheetInfo,
  type SheetRow,
} from "@/clinical-engine/indication-sheet";
import type { SeriesData } from "@/clinical-engine/series";
import { workingWeight, type WorkingWeight } from "@/clinical-engine/working-weight";
import { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/server/audit/audit";
import type { Client } from "@/server/auth/service";
import type { Db, Tx } from "@/server/db/client";
import type { Actor } from "./census";
import { SERIES_SECTION } from "./events";
import { arDateTime, loadAdmissions, type LoadedAdmission } from "./record";
import { todayAR } from "./today";

// Hoja de indicaciones editable (docs/17 PED-59). Nace de la sección 6 del ingreso vigente y se guarda
// aparte, con versión y auditoría; el documento de ingreso no cambia.

export class SheetRuleError extends Error {}

const ACTIVE = new Set(["hospitalizado", "ingreso_incompleto"]);
const NO_SHEET = "La hoja necesita el documento de ingreso con su sección «6. INDICACIONES».";
const CONFLICT = "Otra persona editó la hoja. Volvé a abrirla para ver su versión.";

export type SheetView = {
  blocks: SheetBlock[];
  /** Sección 6 de la que salió la hoja. */
  source: string;
  /** 0 = todavía no se guardó nunca. */
  version: number;
  saved: { by: string; at: string } | null;
  /** El ingreso cambió después de editar la hoja. */
  stale: boolean;
  info: SheetInfo;
  weight: WorkingWeight | null;
  /** El ingreso está firmado. */
  signed: boolean;
  /** El bebé sigue internado: la hoja se puede editar. */
  active: boolean;
  /** Documento de ingreso del que sale. */
  documentId: string | null;
};

const text = z.string().max(2000, "El texto de un renglón es demasiado largo.");
const rowSchema = z.object({
  kind: z.enum(["fen", "med", "line", "heading"]),
  label: text,
  text,
  name: text,
  detail: text,
  route: text,
  every: text,
  hours: z.array(z.int().min(0).max(23)).max(24),
  obs: text,
  w: z.int().min(300).max(10_000).optional(),
});
const blocksSchema = z
  .array(
    z.object({
      id: z.enum(SHEET_BLOCKS.map((b) => b.id) as [BlockId, ...BlockId[]]),
      title: z.string(),
      rows: z.array(rowSchema).max(80, "Demasiados renglones en un bloque."),
    }),
  )
  .refine((v) => v.map((b) => b.id).join() === SHEET_BLOCKS.map((b) => b.id).join(), {
    message: "La hoja no tiene sus cinco bloques.",
  });
export const saveSheetSchema = z.object({
  blocks: blocksSchema,
  source: z.string().max(60_000),
  version: z.int().min(0),
});
export type SaveSheetInput = z.infer<typeof saveSheetSchema>;

/** Lo que no se edita (títulos, rótulos de FEN) sale del servidor; los horarios, en el orden de la hoja. */
function normalize(input: SaveSheetInput["blocks"], before: readonly SheetBlock[]): SheetBlock[] {
  return input.map((b, i) => {
    const old = before[i]!;
    if (b.id === "fen" && b.rows.length !== old.rows.length)
      throw new SheetRuleError("Los renglones de FEN son fijos.");
    const rows = b.rows.map((r, k): SheetRow => {
      if ((r.kind === "fen") !== (b.id === "fen") || (r.kind === "med" && b.id !== "meds"))
        throw new SheetRuleError("Hay un renglón que no corresponde a su bloque.");
      const { w, ...rest } = r;
      return {
        ...rest,
        label: b.id === "fen" ? old.rows[k]!.label : "",
        text: r.text.trim(),
        name: r.name.trim(),
        detail: r.detail.trim(),
        route: r.route.trim(),
        every: r.every.trim(),
        obs: r.obs.trim(),
        hours: HOURS.filter((h) => r.hours.includes(h)),
        ...(w === undefined ? {} : { w }),
      };
    });
    return { id: old.id, title: old.title, rows };
  });
}

function weightNote(w: WorkingWeight | null): string {
  if (!w) return "";
  const from = w.kind === "nacimiento" ? "al nacer" : `real del ${fmtDate(w.date)}`;
  return `Peso: ${from}${w.needsConfirmation ? ", a confirmar" : ""}`;
}

type StoredSheet = {
  blocks: unknown;
  source: string;
  version: number;
  updatedAt: Date;
  updatedById: string | null;
};

/** Hoja vigente: la guardada o, si nadie la editó, la que sale de la sección 6 del ingreso. */
async function viewOf(db: Db | Tx, a: LoadedAdmission, today: string): Promise<SheetView | null> {
  const doc = a.raw.documents
    .filter((d) => d.kind === "admission" && d.status !== "amended")
    .sort((x, y) => x.createdAt.getTime() - y.createdAt.getTime())
    .at(-1);
  const section = doc ? indicationsSection(doc.body) : null;
  const source = section ? section.join("\n") : "";
  const row: StoredSheet | null = await db.indicationSheet.findUnique({ where: { admissionId: a.id } });
  const stored = (row?.blocks ?? null) as SheetBlock[] | null;
  if (!stored && !section) return null;
  const editor =
    stored && row?.updatedById
      ? await db.user.findUnique({ where: { id: row.updatedById }, select: { fullName: true } })
      : null;
  const signer = doc?.status === "validated" ? a.record.signedAdmission : undefined;
  const v = a.record.values;
  const str = (k: string) => (typeof v[k] === "string" ? v[k] : "");
  const birth = str("birthDate") || (a.raw.patient.birthDate?.toISOString().slice(0, 10) ?? "");
  const series = (a.raw.sections.find((s) => s.section === SERIES_SECTION)?.data ?? {}) as SeriesData;
  const weight = workingWeight({ date: birth, weight: v.birthWeight }, series.growth, today);
  const saved = stored && row ? { by: editor?.fullName ?? "—", at: arDateTime(row.updatedAt) } : null;
  return {
    blocks: stored ?? sheetFromSection(section!),
    source: stored ? row!.source : source,
    version: row?.version ?? 0,
    saved: saved && { by: saved.by, at: fmtDate(saved.at) },
    stale: Boolean(stored && source && row!.source !== source),
    signed: Boolean(signer),
    active: ACTIVE.has(a.record.status),
    documentId: doc?.id ?? null,
    weight,
    info: {
      name: a.record.fullName,
      caseNo: str("caseNumber"),
      coverage: str("coverageName") || str("coverage"),
      birth,
      date: today,
      sex: v.sex === "F" || v.sex === "M" ? v.sex : "",
      weightG: weight?.grams ?? null,
      level: a.record.sectorName ?? "",
      note: [
        signer
          ? `Del ingreso firmado${signer.signedAt ? ` el ${fmtDate(signer.signedAt)}` : ""}${signer.signedBy ? ` por ${signer.signedBy}` : ""}`
          : "BORRADOR · SIN VALIDAR",
        saved ? `Editada el ${fmtDate(saved.at)} por ${saved.by}` : "",
        weightNote(weight),
      ]
        .filter(Boolean)
        .join(" · "),
      diagnoses: doc ? admissionDiagnoses(doc.body) : [],
    },
  };
}

/** Hoja de una internación. Internación inexistente: undefined. Sin ingreso con indicaciones: null. */
export async function loadSheet(db: Db | Tx, code: string, today = todayAR()) {
  const [a] = await loadAdmissions(db, { code });
  return a ? await viewOf(db, a, today) : undefined;
}

/** Cambios en la bitácora: alcanza para reconstruir qué se tocó sin guardar la hoja entera. */
const auditChanges = (changes: string[]) => {
  const shown = changes.slice(0, 60).map((x) => (x.length > 400 ? `${x.slice(0, 400)}…` : x));
  return changes.length > shown.length ? [...shown, `y ${changes.length - shown.length} más`] : shown;
};

async function editable(tx: Tx, code: string, version: number, today: string) {
  const [a] = await loadAdmissions(tx, { code });
  if (!a) throw new SheetRuleError("Internación inexistente");
  const view = await viewOf(tx, a, today);
  if (!view) throw new SheetRuleError(NO_SHEET);
  if (!view.active)
    throw new SheetRuleError("El paciente ya egresó: la hoja se puede ver y descargar, no editar.");
  if (view.version !== version) throw new SheetRuleError(CONFLICT);
  return { admissionId: a.id, view };
}

/** Escribe la hoja si nadie la cambió mientras tanto; null = otra persona llegó antes. */
async function store(
  tx: Tx,
  admissionId: string,
  version: number,
  data: { blocks: SheetBlock[] | null; source: string; updatedById: string },
) {
  const blocks = data.blocks === null ? Prisma.DbNull : (data.blocks as unknown as Prisma.InputJsonValue);
  const row = { source: data.source, updatedById: data.updatedById, blocks };
  const { count } = version
    ? await tx.indicationSheet.updateMany({
        where: { admissionId, version },
        data: { ...row, version: version + 1 },
      })
    : await tx.indicationSheet.createMany({ data: [{ admissionId, ...row }], skipDuplicates: true });
  if (!count) throw new SheetRuleError(CONFLICT);
  return version + 1;
}

/** Guarda la hoja editada. Sin cambios no escribe nada. */
export async function saveSheet(
  db: Db,
  actor: Actor,
  code: string,
  input: unknown,
  client: Client,
  today = todayAR(),
): Promise<SheetView> {
  const data = saveSheetSchema.parse(input);
  return db.$transaction(async (tx) => {
    const { admissionId, view } = await editable(tx, code, data.version, today);
    // La primera edición parte del ingreso que esta persona vio: si cambió, no se mezcla.
    if (!view.saved && view.source !== data.source)
      throw new SheetRuleError(
        "Cambiaron las indicaciones del ingreso mientras editabas. Volvé a abrir la hoja.",
      );
    const blocks = normalize(data.blocks, view.blocks);
    const changes = sheetChanges(view.blocks, blocks);
    if (!changes.length) return view;
    await store(tx, admissionId, view.version, { blocks, source: view.source, updatedById: actor.userId });
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "indications.sheet_saved",
      entity: "admission",
      entityId: code,
      ip: client.ip,
      diff: { changes: auditChanges(changes) },
    });
    return (await loadSheet(tx, code, today))!;
  });
}

/** Descarta lo editado y vuelve a traer las indicaciones del ingreso. Lo descartado queda en la bitácora. */
export async function resetSheet(
  db: Db,
  actor: Actor,
  code: string,
  version: number,
  client: Client,
  today = todayAR(),
): Promise<SheetView> {
  return db.$transaction(async (tx) => {
    const { admissionId, view } = await editable(tx, code, z.int().min(0).parse(version), today);
    if (!view.saved) return view;
    await store(tx, admissionId, version, { blocks: null, source: "", updatedById: actor.userId });
    const fresh = await loadSheet(tx, code, today);
    if (!fresh) throw new SheetRuleError(NO_SHEET);
    await writeAudit(tx, {
      userId: actor.userId,
      role: actor.role,
      action: "indications.sheet_reset",
      entity: "admission",
      entityId: code,
      ip: client.ip,
      diff: {
        editedBy: view.saved.by,
        editedAt: view.saved.at,
        discarded: auditChanges(sheetChanges(fresh.blocks, view.blocks)),
      },
    });
    return fresh;
  });
}
