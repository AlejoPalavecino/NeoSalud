import { computeDraftDiff, admissionSnapshot, stayInput, type Snapshot } from "./drafts";
import { fmtGa, num } from "./format";
import { igVeryPreterm, sizeForGestationalAge } from "./growth";
import { deriveCatheters, deriveRespiratory, type Coverage, type RespEvent } from "./hospitalization";
import type { ClinicalRecord } from "./record";
import { hypertensiveDisorders, PENDING_OFFICIAL } from "./scores";
import { admissionMissingCore } from "./unit";

// Filas de las exportaciones (maqueta viewExportacion y los botones de descarga): base maestra con
// variables primarias y derivadas, y la lista de errores y deuda de registro.

export type MasterRow = {
  code: string;
  hc: string;
  fullName: string;
  sex: string;
  gaWeeks: number | null;
  gaDays: number | null;
  ga: string;
  birthWeight: number | null;
  /** Fenton 2025: bloqueado hasta tener las tablas oficiales. */
  fenton: string;
  /** INTERGROWTH-21st (24 a 32+6 semanas): PEG / AEG / GEG o «no calculable». */
  intergrowth: string;
  hypertensive: string;
  o2Days: number;
  dbpJensen: string;
  catheterDays: number;
  status: string;
};

const text = (v: unknown) => (v === null || v === undefined ? "" : String(v));

export function masterRow(rec: ClinicalRecord, asOf: string): MasterRow {
  const v = rec.values;
  const s = stayInput(rec, asOf);
  const resp = deriveRespiratory(
    rec.timelines.resp as unknown as RespEvent[],
    rec.coverage.resp as Coverage,
    s,
  );
  const cath = deriveCatheters(rec.timelines.cath as never, s);
  const htn = hypertensiveDisorders(rec);
  const ig = igVeryPreterm("weight", v.gaWeeks, v.gaDays, v.sex, v.birthWeight);
  return {
    code: rec.code,
    hc: text(v.hc),
    fullName: rec.fullName,
    sex: text(v.sex),
    gaWeeks: num(v.gaWeeks),
    gaDays: num(v.gaDays),
    ga: fmtGa(v.gaWeeks, v.gaDays, ""),
    birthWeight: num(v.birthWeight),
    fenton: PENDING_OFFICIAL,
    intergrowth: ig.status === "ok" ? sizeForGestationalAge(ig.percentile) : "no calculable",
    hypertensive: `${htn.value}${htn.items.length ? ` (${htn.items.join("; ")})` : ""}`,
    o2Days: resp.totals.o2,
    dbpJensen: resp.jensen,
    catheterDays: cath.totalDays,
    status: rec.status,
  };
}

export type DebtRow = { code: string; fullName: string; issue: string; action: string };

/** Errores y deuda de registro de un paciente (maqueta viewExportacion debtRows). */
export function debtRows(rec: ClinicalRecord, admissionSnap: Snapshot | null): DebtRow[] {
  const out: DebtRow[] = [];
  const row = (issue: string, action: string) =>
    out.push({ code: rec.code, fullName: rec.fullName, issue, action });
  if (rec.status === "ingreso_incompleto") row("Ingreso sin validar", "Completar y firmar nota de ingreso");
  const ga = num(rec.values.gaWeeks);
  if (ga !== null && ga < 32 && rec.coverage.resp !== "completa")
    row("Cronología respiratoria abierta", "Confirmar cobertura al corte clínico");
  if (computeDraftDiff(admissionSnap, admissionSnapshot(rec)).length)
    row("Borrador de ingreso desfasado", "Regenerar borrador tras edición");
  const missing = admissionMissingCore(rec);
  if (missing.length)
    row(
      `${missing.length} variables núcleo sin responder`,
      missing
        .slice(0, 4)
        .map((f) => f.label)
        .join(", ") + (missing.length > 4 ? "…" : ""),
    );
  return out;
}
