import ExcelJS from "exceljs";
import { COLUMN_BY_HEADER, DATA_SHEET, IMPORT_COLUMNS, MAX_BYTES, MAX_ROWS } from "./columns";

// Lectura y plantilla del .xlsx de importación (ExcelJS). Solo se leen valores: las fórmulas aportan
// su resultado guardado y nunca se evalúan.

export type Cell = string | number | Date | null;
export type SheetRow = { rowNumber: number; cells: Record<string, Cell> };
export type ReadResult = { rows: SheetRow[]; ignoredColumns: string[] };

export class ImportFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportFileError";
  }
}

/** Normaliza un encabezado: minúsculas, sin tildes, espacios y guiones como «_». */
export function normHeader(h: string): string {
  return h
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function cellValue(v: ExcelJS.CellValue): Cell {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v;
  if (typeof v === "number") return v;
  if (typeof v === "string") return v.trim() === "" ? null : v.trim();
  if (typeof v === "boolean") return v ? "Sí" : "No";
  if (typeof v === "object") {
    if ("result" in v) return cellValue((v as ExcelJS.CellFormulaValue).result as ExcelJS.CellValue);
    if ("richText" in v) return cellValue(v.richText.map((t) => t.text).join(""));
    if ("text" in v) return cellValue(String((v as { text: unknown }).text));
  }
  return null;
}

/** Lee la hoja «Pacientes» (o la primera) de un .xlsx. La fila 1 son los encabezados. */
export async function readImportFile(file: Buffer | Uint8Array, fileName: string): Promise<ReadResult> {
  if (!/\.xlsx$/i.test(fileName)) throw new ImportFileError("Solo se aceptan planillas Excel .xlsx");
  if (file.byteLength > MAX_BYTES) throw new ImportFileError("El archivo supera los 2 MB");
  // Un .xlsx es un ZIP: empieza con «PK».
  if (file.byteLength < 4 || file[0] !== 0x50 || file[1] !== 0x4b)
    throw new ImportFileError("El archivo no es un .xlsx válido");

  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(file as unknown as ExcelJS.Buffer);
  } catch {
    throw new ImportFileError("No se pudo abrir la planilla: el archivo está dañado o no es un .xlsx");
  }
  const ws = wb.getWorksheet(DATA_SHEET) ?? wb.worksheets[0];
  if (!ws) throw new ImportFileError("La planilla no tiene hojas");

  const byCol = new Map<number, string>();
  const ignoredColumns: string[] = [];
  ws.getRow(1).eachCell((cell, col) => {
    const raw = String(cellValue(cell.value) ?? "");
    if (!raw) return;
    // «sector» es el encabezado de las planillas anteriores a los niveles de cuidado.
    const h = normHeader(raw) === "sector" ? "nivel_cuidados" : normHeader(raw);
    if (COLUMN_BY_HEADER.has(h)) byCol.set(col, h);
    else ignoredColumns.push(raw);
  });
  const missing = IMPORT_COLUMNS.filter((c) => c.required && ![...byCol.values()].includes(c.header));
  if (missing.length)
    throw new ImportFileError(
      `Faltan columnas obligatorias: ${missing.map((c) => c.header).join(", ")}. Usá la plantilla oficial.`,
    );

  const rows: SheetRow[] = [];
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const cells: Record<string, Cell> = {};
    let any = false;
    for (const [col, h] of byCol) {
      const v = cellValue(row.getCell(col).value);
      cells[h] = v;
      if (v !== null) any = true;
    }
    if (!any) continue;
    rows.push({ rowNumber: r, cells });
    if (rows.length > MAX_ROWS)
      throw new ImportFileError(`La planilla tiene más de ${MAX_ROWS} filas: dividila en varios archivos`);
  }
  if (!rows.length) throw new ImportFileError("La planilla no tiene filas con datos");
  return { rows, ignoredColumns };
}

/** Plantilla oficial: hoja «Pacientes» solo con encabezados y hoja «Instrucciones» con un ejemplo. */
export async function importTemplate(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "NeoSalud";
  const ws = wb.addWorksheet(DATA_SHEET, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = IMPORT_COLUMNS.map((c) => ({
    header: c.header,
    key: c.header,
    width: Math.max(14, c.header.length + 4),
    style: c.key === "birthDate" || c.key === "admitDate" ? { numFmt: "dd/mm/yyyy" } : {},
  }));
  ws.getRow(1).font = { bold: true };

  const help = wb.addWorksheet("Instrucciones");
  help.columns = [
    { header: "Columna", width: 18 },
    { header: "Obligatoria", width: 12 },
    { header: "Qué va", width: 70 },
    { header: "Ejemplo (ficticio)", width: 22 },
  ];
  help.getRow(1).font = { bold: true };
  for (const c of IMPORT_COLUMNS) help.addRow([c.header, c.required ? "Sí" : "No", c.help, c.example]);
  help.addRow([]);
  for (const line of [
    "Cargá los datos en la hoja «Pacientes», una fila por paciente, sin cambiar los encabezados.",
    "Lo que no se sabe se deja vacío: queda «Sin responder» en la ficha, nunca se completa solo.",
    "Si la HC ya existe, sexo y fecha de nacimiento tienen que coincidir con la ficha (barrera de 3 identificadores).",
    "Nada se guarda hasta que alguien revisa cada fila en la bandeja y confirma el lote.",
  ])
    help.addRow([line]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
