import { FIELD_BY_KEY, SECTION_BY_ID, sectionSchema, type FieldValue } from "@/clinical-schema";
import { fmtDate } from "@/clinical-engine/format";
import { IMPORT_COLUMNS } from "./columns";
import type { Cell, SheetRow } from "./workbook";
import { normalizeLevel } from "@/clinical-engine/care-levels";

// Análisis de cada fila de la planilla (maqueta viewImportar): normaliza las celdas, valida con el
// esquema clínico y aplica la barrera de 3 identificadores (HC + sexo + fecha de nacimiento).
// Diferencias deliberadas con la maqueta: lo vacío queda vacío (no se completa EG 37 ni 3.000 g) y
// una actualización muestra cada cambio para aprobarlo; nunca pisa en silencio.

export type RowKind = "create" | "update" | "unchanged" | "blocked" | "error";
export type IssueLevel = "error" | "blocked" | "warning";
export type Issue = { level: IssueLevel; text: string };
export type Change = { key: string; label: string; current: FieldValue; proposed: FieldValue };
export type IdCheck = { hc: boolean; sex: boolean; birthDate: boolean };

export type RowData = {
  fullName: string | null;
  sectorName: string | null;
  sectorId: string | null;
  /** Valores del esquema leídos de la fila (sin los vacíos). */
  values: Record<string, FieldValue>;
  idCheck: IdCheck | null;
  target: { code: string; fullName: string } | null;
};

export type AnalyzedRow = {
  rowNumber: number;
  kind: RowKind;
  data: RowData;
  changes: Change[];
  issues: Issue[];
  targetId: string | null;
};

/** Internación existente con la que se compara una HC (la más reciente del paciente). */
export type ExistingAdmission = {
  patientId: string;
  admissionId: string;
  code: string;
  fullName: string;
  sectorId: string | null;
  sectorName: string | null;
  active: boolean;
  values: Record<string, FieldValue | undefined>;
};

const INTEGER_KEYS = new Set(["gaWeeks", "gaDays", "birthWeight", "maternalAge"]);
const SEX: Record<string, string> = {
  f: "F",
  femenino: "F",
  m: "M",
  masculino: "M",
  i: "I",
  indeterminado: "I",
};

const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

function isoDate(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

/** Celda → fecha ISO. Acepta celdas de fecha, dd/mm/aaaa (con / - o .) y aaaa-mm-dd. */
export function parseDateCell(v: Cell): string | null | undefined {
  if (v === null) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? undefined : v.toISOString().slice(0, 10);
  if (typeof v === "number") return undefined;
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v);
  if (m) return isoDate(Number(m[3]), Number(m[2]), Number(m[1])) ?? undefined;
  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (m) return isoDate(Number(m[1]), Number(m[2]), Number(m[3])) ?? undefined;
  return undefined;
}

/** Celda → número. Acepta coma decimal; no acepta separador de miles. undefined = inválido. */
export function parseNumberCell(v: Cell): number | null | undefined {
  if (v === null) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  if (v instanceof Date) return undefined;
  const s = v.replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return undefined;
  return Number(s);
}

const text = (v: Cell): string | null =>
  v === null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim() || null;

/** Normaliza y valida una fila contra el esquema. No mira la base. */
export function normalizeRow(
  cells: Record<string, Cell>,
  today: string,
): {
  fullName: string | null;
  sectorName: string | null;
  values: Record<string, FieldValue>;
  errors: string[];
} {
  const errors: string[] = [];
  const values: Record<string, FieldValue> = {};
  for (const col of IMPORT_COLUMNS) {
    if (!col.key) continue;
    const raw = cells[col.header] ?? null;
    if (raw === null) continue;
    const field = FIELD_BY_KEY.get(col.key)!;
    let v: FieldValue | undefined;
    if (col.key === "sex") {
      v = SEX[plain(String(raw))];
      if (!v) {
        errors.push(`Sexo: «${String(raw)}» no es F, M ni I`);
        continue;
      }
    } else if (field.type === "date") {
      v = parseDateCell(raw);
      if (v === undefined) {
        errors.push(`${col.label}: «${text(raw)}» no es una fecha (usá dd/mm/aaaa)`);
        continue;
      }
      if (v && v > today) {
        errors.push(`${col.label}: ${fmtDate(v)} es posterior a hoy`);
        continue;
      }
    } else if (field.type === "number") {
      v = parseNumberCell(raw);
      if (v === undefined) {
        errors.push(`${col.label}: «${text(raw)}» no es un número`);
        continue;
      }
      if (v !== null && INTEGER_KEYS.has(col.key) && !Number.isInteger(v)) {
        errors.push(`${col.label}: tiene que ser un número entero`);
        continue;
      }
    } else {
      v = text(raw);
    }
    if (v === null || v === undefined) continue;
    const section = SECTION_BY_ID.get(field.sectionId)!;
    const check = sectionSchema(section).safeParse({ [col.key]: v });
    if (!check.success) {
      errors.push(...check.error.issues.map((i) => i.message));
      continue;
    }
    values[col.key] = v;
  }
  if (values.birthDate && values.admitDate && values.admitDate < values.birthDate)
    errors.push("La fecha de ingreso es anterior a la de nacimiento");
  return {
    fullName: text(cells.nombre ?? null),
    sectorName: text(cells.nivel_cuidados ?? null),
    values,
    errors,
  };
}

/** Nivel por código, nombre o sector de la versión anterior, sin importar mayúsculas ni tildes. */
const findSector = (sectors: readonly { id: string; name: string }[], text: string) =>
  normalizeLevel(text, sectors);

const same = (a: FieldValue | undefined, b: FieldValue | undefined) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Muestra un valor para la bandeja («Sin responder» si está vacío). */
export function showValue(key: string, v: FieldValue | undefined): string {
  if (v === null || v === undefined || v === "") return "Sin responder";
  const f = FIELD_BY_KEY.get(key);
  if (f?.type === "date" && typeof v === "string") return fmtDate(v);
  if (typeof v === "number") return String(v).replace(".", ",");
  return Array.isArray(v) ? v.join(", ") : String(v);
}

/**
 * Analiza todas las filas. `existing` agrupa por HC las internaciones encontradas en la base (una
 * por paciente: la más reciente); `sectors` son los sectores activos.
 */
export function analyzeRows(
  rows: SheetRow[],
  existing: ReadonlyMap<string, ExistingAdmission[]>,
  sectors: readonly { id: string; name: string }[],
  today: string,
): AnalyzedRow[] {
  const hcCount = new Map<string, number>();
  for (const r of rows) {
    const hc = text(r.cells.hc ?? null);
    if (hc) hcCount.set(hc, (hcCount.get(hc) ?? 0) + 1);
  }
  return rows.map((r) => {
    const n = normalizeRow(r.cells, today);
    const issues: Issue[] = n.errors.map((t) => ({ level: "error", text: t }));
    const data: RowData = {
      fullName: n.fullName,
      sectorName: n.sectorName,
      sectorId: null,
      values: n.values,
      idCheck: null,
      target: null,
    };
    const out = (kind: RowKind, extra: Partial<AnalyzedRow> = {}): AnalyzedRow => ({
      rowNumber: r.rowNumber,
      kind,
      data,
      changes: [],
      issues,
      targetId: null,
      ...extra,
    });
    const hc = n.values.hc as string | undefined;
    if (!hc) issues.push({ level: "error", text: "Falta la HC" });
    else if ((hcCount.get(hc) ?? 0) > 1)
      issues.push({ level: "error", text: `La HC ${hc} está repetida en la planilla` });
    if (!n.values.sex && !n.errors.some((e) => e.startsWith("Sexo")))
      issues.push({ level: "error", text: "Falta el sexo (identificador obligatorio)" });
    if (!n.values.birthDate && !n.errors.some((e) => e.startsWith("Fecha de nacimiento")))
      issues.push({ level: "error", text: "Falta la fecha de nacimiento (identificador obligatorio)" });
    if (issues.length) return out("error");

    const found = existing.get(hc!) ?? [];
    if (!found.length) {
      // Ingreso nuevo: mismo servicio que el ingreso rápido.
      if (!n.fullName) issues.push({ level: "error", text: "Falta el nombre para el ingreso nuevo" });
      if (n.sectorName) {
        const s = findSector(sectors, n.sectorName);
        if (s) data.sectorId = s.id;
        else
          issues.push({ level: "error", text: `Nivel de cuidados «${n.sectorName}» inexistente o inactivo` });
      }
      if (issues.length) return out("error");
      const empty = IMPORT_COLUMNS.filter((c) => c.key && !(c.key in n.values) && !c.required);
      if (empty.length)
        issues.push({
          level: "warning",
          text: `Quedan sin responder: ${empty.map((c) => c.label).join(", ")}`,
        });
      return out("create");
    }
    if (found.length > 1) {
      issues.push({
        level: "blocked",
        text: `La HC ${hc} figura en ${found.length} pacientes distintos: revisar antes de importar`,
      });
      data.idCheck = { hc: false, sex: false, birthDate: false };
      return out("blocked");
    }

    // Actualización: barrera de 3 identificadores. Un identificador vacío en la ficha no verifica.
    const t = found[0]!;
    data.target = { code: t.code, fullName: t.fullName };
    const idCheck: IdCheck = {
      hc: true,
      sex: same(t.values.sex, n.values.sex),
      birthDate: same(t.values.birthDate, n.values.birthDate),
    };
    data.idCheck = idCheck;
    if (!idCheck.sex || !idCheck.birthDate) {
      const what = [
        !idCheck.sex &&
          `sexo (ficha: ${showValue("sex", t.values.sex)}; planilla: ${showValue("sex", n.values.sex)})`,
        !idCheck.birthDate &&
          `fecha de nacimiento (ficha: ${showValue("birthDate", t.values.birthDate)}; planilla: ${showValue("birthDate", n.values.birthDate)})`,
      ].filter(Boolean);
      issues.push({
        level: "blocked",
        text: `Bloqueo 3-ID: no coincide ${what.join(" ni ")} con ${t.code}`,
      });
      return out("blocked", { targetId: t.admissionId });
    }

    const changes: Change[] = [];
    for (const col of IMPORT_COLUMNS) {
      if (!col.key || col.key === "hc" || col.key === "sex" || col.key === "birthDate") continue;
      const proposed = n.values[col.key];
      if (proposed === undefined || same(t.values[col.key], proposed)) continue;
      changes.push({ key: col.key, label: col.label, current: t.values[col.key] ?? null, proposed });
    }
    const replaced = changes.filter((c) => c.current !== null);
    if (replaced.length)
      issues.push({
        level: "warning",
        text: `Reemplaza datos ya cargados: ${replaced.map((c) => c.label).join(", ")}`,
      });
    if (n.fullName && plain(n.fullName) !== plain(t.fullName))
      issues.push({
        level: "warning",
        text: `El nombre en la planilla («${n.fullName}») no coincide con la ficha; no se modifica`,
      });
    if (n.sectorName && t.sectorId && findSector(sectors, n.sectorName)?.id !== t.sectorId)
      issues.push({
        level: "warning",
        text: `El nivel de cuidados no se cambia por importación (ficha: ${t.sectorName}); usá «Cambiar nivel de cuidados»`,
      });
    if (!t.active)
      issues.push({ level: "warning", text: `${t.code} ya tiene desenlace: se completa la ficha cerrada` });
    return out(changes.length ? "update" : "unchanged", { changes, targetId: t.admissionId });
  });
}
