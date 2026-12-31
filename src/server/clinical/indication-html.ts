import { columnPercents, gridHeight, sheetGrid, type GridRow } from "@/clinical-engine/indication-grid";
import type { SheetBlock, SheetInfo } from "@/clinical-engine/indication-sheet";

// Hoja de indicaciones para imprimir: una A4 apaisada con el formato del servicio. Sale de la misma
// grilla que la pantalla donde se edita. La letra se achica si hay muchas indicaciones, hasta un mínimo
// legible; más que eso, sigue en otra hoja con el encabezado repetido.

const PAGE_HEIGHT = 714; // A4 apaisada menos los márgenes, en px
const MAX_SCALE = 0.94;
const MIN_SCALE = 0.66;

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function indicationSheetHtml(
  institution: string,
  info: SheetInfo,
  blocks: readonly SheetBlock[],
  code: string,
): string {
  const grid = sheetGrid(info, blocks);
  const k = Math.max(MIN_SCALE, Math.min(MAX_SCALE, PAGE_HEIGHT / gridHeight(grid)));
  const tr = (r: GridRow) =>
    `<tr style="--h:${r.min}">${r.cells
      .map(
        (c) =>
          `<td class="if-${c.style}"${c.to > c.from ? ` colspan="${c.to - c.from + 1}"` : ""}${c.rowSpan ? ` rowspan="${c.rowSpan}"` : ""}>${c.logo ? `<strong>${esc(institution)}</strong>` : esc(c.text).replace(/\n/g, "<br>")}</td>`,
      )
      .join("")}</tr>`;
  return `<!DOCTYPE html>
<html lang="es-AR"><head><meta charset="utf-8"><title>Hoja de indicaciones · ${esc(code)}</title>
<style>
  @page { size: A4 landscape; margin: 10mm 10mm 10mm 15mm; }
  body { margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .ind-form { --k: ${k.toFixed(3)}px; width: calc(100% - 1px); table-layout: fixed; border-collapse: collapse; font-family: Arial, "Liberation Sans", Helvetica, sans-serif; line-height: 1.25; color: #161616; }
  tr { height: calc(var(--h) * var(--k)); break-inside: avoid; }
  td { padding: 0 calc(3 * var(--k)); border: 1px solid #a7a7a7; vertical-align: middle; font-size: calc(12 * var(--k)); overflow-wrap: break-word; }
  .if-title, .if-small, .if-label, .if-labelS, .if-value, .if-date, .if-weight, .if-head, .if-hour, .if-hourShift, .if-num, .if-slot, .if-slotShift { text-align: center; }
  .if-title, .if-label, .if-labelS, .if-head, .if-hour, .if-hourShift, .if-section, .if-rowLabel, .if-slot, .if-slotShift { font-weight: 700; }
  .if-title { font-size: calc(14 * var(--k)); }
  .if-small, .if-label, .if-num { padding: 0; font-size: calc(10 * var(--k)); }
  .if-head, .if-section, .if-rowLabel, .if-obs { font-size: calc(11 * var(--k)); }
  .if-hour, .if-hourShift, .if-labelS { padding: 0; font-size: calc(9 * var(--k)); }
  .if-labelS { font-size: calc(8 * var(--k)); }
  .if-slot, .if-slotShift, .if-head { padding: 0; }
  .if-head, .if-hour, .if-hourShift { background: #f2f2f2; }
  .if-section { background: #eaeaea; }
  .if-med { background: #f7f7f7; }
  .if-hourShift, .if-slotShift { border-left: 2px solid #161616; }
</style></head>
<body><table class="ind-form"><colgroup>${columnPercents(grid)
    .map((w) => `<col style="width:${w}">`)
    .join(
      "",
    )}</colgroup><thead>${grid.head.map(tr).join("")}</thead><tbody>${grid.body.map(tr).join("")}</tbody></table></body></html>`;
}
