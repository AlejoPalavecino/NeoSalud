// CSV para Excel en castellano: separador configurable, todo entre comillas y BOM para que Excel
// lea bien los acentos. Las celdas que empiezan con = + - @ se anteponen con ' para que una hoja de
// cálculo no las interprete como fórmulas.

const FORMULA = /^[=+\-@\t\r]/;

export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  if (FORMULA.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function toCsv(header: readonly string[], rows: readonly (readonly unknown[])[], sep = ","): string {
  return "﻿" + [header, ...rows].map((r) => r.map(csvCell).join(sep)).join("\n") + "\n";
}

export function downloadHeaders(filename: string, type: string) {
  return {
    "Content-Type": type,
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Cache-Control": "no-store",
  };
}
