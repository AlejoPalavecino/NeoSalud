import { fmtDate } from "./format";
import type { BlockId, EditableKey, SheetBlock, SheetInfo, SheetRow } from "./indication-sheet";

// Grilla de la hoja de indicaciones con el formato del servicio (docs/15 PED-51), portada de
// maqueta/xlsx.js. Es la misma para la pantalla que se edita y para el PDF: lo que se ve es lo que sale.

const FIRST_HOUR = 6; // los turnos de enfermería son de 6 horas, desde las 6
const SHIFT_HOURS = 6;
export const HOURS: readonly number[] = Array.from({ length: 24 }, (_, i) => (FIRST_HOUR + i) % 24);

/** Ancho relativo de cada columna. */
export const WIDTHS: readonly number[] = [3.6, 15, 27, 34, 6.4, 7.8, ...HOURS.map(() => 2.4), 11, 11, 11];
const H0 = 6; // primera columna de horas
const LAST = WIDTHS.length - 1;
const HEAD_ROWS = 5;

export type CellEdit = EditableKey | "n" | "hour" | "section";
export type GridCell = {
  from: number;
  to: number;
  text: string;
  /** Estilo «if-…» de la hoja. */
  style: string;
  rowSpan?: number;
  /** Celda del logo o el nombre de la institución. */
  logo?: boolean;
  /** Dato de la hoja que muestra, para editarla. */
  edit?: CellEdit;
  hour?: number;
};
export type GridRow = {
  /** Alto mínimo. */
  min: number;
  /** Alto estimado con el texto. */
  height: number;
  cells: GridCell[];
  ref?: { block: BlockId; row?: number };
};
export type Grid = { widths: readonly number[]; head: GridRow[]; body: GridRow[] };

/** Renglones que ocupa un texto con «per» caracteres por renglón. */
function lineCount(text: string, per: number): number {
  return text.split("\n").reduce((total, part) => {
    let used = 0;
    let lines = 1;
    for (const w of part.split(" ")) {
      if (used && used + 1 + w.length > per) {
        lines++;
        used = w.length;
      } else used += (used ? 1 : 0) + w.length;
      while (used > per) {
        lines++;
        used -= per;
      }
    }
    return total + lines;
  }, 0);
}
const heightFor = (min: number, ...texts: (readonly [string, number])[]) =>
  Math.max(min, ...texts.map(([t, per]) => lineCount(t, per) * 15.5 + 2));
export const gridHeight = (g: Grid) => [...g.head, ...g.body].reduce((a, r) => a + r.height, 0);

const DAY_MS = 86_400_000;
function ageDays(birth: string, date: string): string {
  if (!birth || !date) return "";
  const d = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${birth}T00:00:00Z`)) / DAY_MS);
  return d < 0 ? "Revisar" : String(d);
}

const c = (
  from: number,
  to: number,
  text: string,
  style: string,
  more: Partial<GridCell> = {},
): GridCell => ({
  from,
  to,
  text,
  style,
  ...more,
});

export function sheetGrid(info: SheetInfo, blocks: readonly SheetBlock[]): Grid {
  const rows: GridRow[] = [];
  const add = (min: number, cells: GridCell[], height = min, ref?: GridRow["ref"]) =>
    rows.push({ min, height, cells, ...(ref ? { ref } : {}) });
  add(28, [
    c(0, 2, "", "value", { rowSpan: 2, logo: true }),
    c(3, 29, "INDICACIONES MÉDICAS DE NEONATOLOGÍA / RECETARIO INTERNACIÓN", "title"),
    c(30, 32, "HOJA N.º ______", "small", { rowSpan: 2 }),
  ]);
  add(
    24,
    [
      c(3, 13, info.note, "small"),
      c(14, 29, `Nivel de cuidados: ${info.level || "____________________"}`, "small"),
    ],
    heightFor(24, [info.note, 58]),
  );
  add(17, [
    c(0, 2, "RN APELLIDO Y NOMBRE", "label"),
    c(3, 3, "N.º CASO", "label"),
    c(4, 10, "OBRA SOCIAL", "label"),
    c(11, 17, "F. NACIMIENTO", "label"),
    c(18, 20, "EDAD (d)", "labelS"),
    c(21, 22, "SEXO", "labelS"),
    c(23, 28, "PESO (g)", "label"),
    c(29, 32, "FECHA DE INDICACIÓN", "label"),
  ]);
  add(
    22,
    [
      c(0, 2, info.name, "value"),
      c(3, 3, info.caseNo, "value"),
      c(4, 10, info.coverage, "value"),
      c(11, 17, fmtDate(info.birth), "date"),
      c(18, 20, ageDays(info.birth, info.date), "value"),
      c(21, 22, info.sex, "value"),
      c(23, 28, info.weightG === null ? "" : info.weightG.toLocaleString("es-AR"), "weight"),
      c(29, 32, fmtDate(info.date), "date"),
    ],
    heightFor(22, [info.name, 38], [info.coverage, 22]),
  );
  const shift = (i: number) => i % SHIFT_HOURS === 0;
  add(
    25,
    [
      c(0, 0, "N.º", "head"),
      c(1, 2, "Indicación / medicación", "head"),
      c(3, 3, "Dosis / preparación / detalle", "head"),
      c(4, 4, "Vía", "head"),
      c(5, 5, "Cada\n(h)", "head"),
      ...HOURS.map((h, i) => c(H0 + i, H0 + i, String(h), shift(i) ? "hourShift" : "hour")),
      c(30, 32, "Observaciones", "head"),
    ],
    28,
  );
  const tail = (r: SheetRow) => [
    ...HOURS.map((h, i) =>
      c(H0 + i, H0 + i, r.hours.includes(h) ? "X" : "", shift(i) ? "slotShift" : "slot", {
        edit: "hour",
        hour: h,
      }),
    ),
    c(30, 32, r.obs, "obs", { edit: "obs" }),
  ];
  const spare: GridRow[] = []; // renglones de medicación libres
  for (const b of blocks) {
    add(18, [c(0, LAST, b.title, "section", { edit: "section" })], 18, { block: b.id });
    let n = 0;
    b.rows.forEach((r, row) => {
      const ref = { block: b.id, row };
      const obs = [r.obs, 26] as const;
      if (r.kind === "fen")
        add(
          17,
          [
            c(0, 0, "", "num"),
            c(1, 1, r.label, "rowLabel"),
            c(2, 5, r.text, "text", { edit: "text" }),
            ...tail(r),
          ],
          heightFor(17, [r.text, 70], [r.label, 15], obs),
          ref,
        );
      else if (r.kind === "med") {
        add(
          27,
          [
            c(0, 0, String(++n), "num", { edit: "n" }),
            c(1, 2, r.name, "med", { edit: "name" }),
            c(3, 3, r.detail, "text", { edit: "detail" }),
            c(4, 4, r.route, "small", { edit: "route" }),
            c(5, 5, r.every, "small", { edit: "every" }),
            ...tail(r),
          ],
          heightFor(27, [r.name, 38], [r.detail, 31], obs),
          ref,
        );
        if (!r.name && !r.detail && !r.obs) spare.push(rows.at(-1)!);
      } else {
        const min = b.id === "resp" ? 20 : 17;
        add(
          min,
          [
            c(0, 0, "", "num", { edit: "n" }),
            c(1, 5, r.text, r.kind === "heading" ? "rowLabel" : "text", { edit: "text" }),
            ...tail(r),
          ],
          heightFor(min, [r.text, 87], obs),
          ref,
        );
      }
    });
  }
  const dx = info.diagnoses.map((d, i) => `${i + 1}. ${d}`).join("\n");
  add(17, [
    c(0, 3, "DIAGNÓSTICOS", "label"),
    c(4, 21, "SELLO Y FIRMA DEL MÉDICO", "label"),
    c(22, 32, "FIRMA Y SELLO DE FARMACIA", "label"),
  ]);
  add(34, [c(0, 3, dx, "obs"), c(4, 21, "", "obs"), c(22, 32, "", "obs")], heightFor(34, [dx, 76]));
  // Con muchas indicaciones, los renglones libres se afinan para que la letra no quede chica al imprimir.
  if (rows.reduce((a, r) => a + r.height, 0) > 800)
    spare.forEach((r) => {
      r.min = r.height = 20;
    });
  return { widths: WIDTHS, head: rows.slice(0, HEAD_ROWS), body: rows.slice(HEAD_ROWS) };
}

/** Ancho de cada columna, en porcentaje. */
export const columnPercents = (g: Grid) => {
  const total = g.widths.reduce((a, w) => a + w, 0);
  return g.widths.map((w) => `${((w * 100) / total).toFixed(3)}%`);
};
