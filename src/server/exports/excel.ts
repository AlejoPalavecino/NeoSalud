import ExcelJS from "exceljs";
import type { Tally } from "@/clinical-engine/statistics";
import { fmtDate } from "@/clinical-engine/format";
import { masterCells, masterHeader, type ExportDataset } from "./dataset";
import { DICTIONARY_VERSION, dictionaryRows } from "./dictionary";

// Excel Maestro (maqueta viewExportacion: «Vista previa de las 7 hojas»): un único .xlsx con
// metadatos, base maestra, cómo leer los valores, diccionario, resumen, tasas y deuda de registro.

export const SHEETS = [
  ["metadatos", "1. Metadatos"],
  ["base", "2. Base maestra"],
  ["como-leer", "3. Cómo leer los valores"],
  ["diccionario", "4. Diccionario de datos"],
  ["resumen", "5. Resumen estadístico"],
  ["tasas", "6. Tasas de morbilidad"],
  ["errores", "7. Errores y deuda de registro"],
] as const;
export type SheetId = (typeof SHEETS)[number][0];

export const HOW_TO_READ: [string, string, string][] = [
  ["Sí / No", "Dato registrado por el equipo", "Entra al numerador (Sí) y al denominador (Sí + No)."],
  [
    "NA",
    "No aplica: el paciente nunca estuvo en riesgo (p. ej. ROP en un RN de término)",
    "Sale del numerador y del denominador.",
  ],
  [
    "SD",
    "Sin dato: estaba en riesgo y no se consignó",
    "Deuda de registro. No se cuenta como «No»: se informa aparte.",
  ],
  ["(vacío)", "Variable sin responder en la ficha", "Nunca se interpreta como normal."],
  [
    "Derivada",
    "Calculada por la app (tamaño al nacer, DBP, días-catéter, etc.)",
    "No se edita a mano: se corrige el dato de origen.",
  ],
];

export function rateRows(d: ExportDataset): [string, Tally][] {
  const st = d.stats;
  return [
    ["DBP (< 32 sem)", st.dbp],
    ["ROP cualquier estadio", st.ropAny],
    ["ROP grave o tratada", st.ropSevere],
    ["HIV cualquier grado", st.hivAny],
    ["HIV grado III–IV", st.hivSevere],
    ["NEC", st.nec],
    ["DAP", st.dap],
    ["Sepsis precoz", st.earlySepsis],
    ["Sepsis tardía", st.lateSepsis],
    ["IAAS", st.iaas],
  ];
}

export function summaryRows(d: ExportDataset): [string, string, string][] {
  const st = d.stats;
  return [
    [
      "Mortalidad (desenlace conocido)",
      `${st.mortalityRate ?? "—"}%`,
      `${st.deceased}/${st.knownOutcomeCount} (${st.stillHosp} aún internados)`,
    ],
    [
      "DBP (< 32 sem)",
      `${st.dbp.rate ?? "—"}%`,
      `${st.dbp.yes}/${st.dbp.denom} · ${st.dbp.missing} sin dato · ${st.dbp.na} fuera de riesgo`,
    ],
    [
      "Bacteriemia / 1.000 días-catéter",
      String(st.clabsiRate1000 ?? "—"),
      `${st.clabsiEvents} en ${st.totalCatheterDays} días-catéter`,
    ],
  ];
}

export function metadataRows(d: ExportDataset, exportedBy: string): [string, string][] {
  return [
    ["Institución", d.institution],
    ["Fecha de exportación", fmtDate(d.today)],
    ["Usuario exportador", exportedBy],
    ["Versión de diccionario", DICTIONARY_VERSION],
    ["Pacientes incluidos", String(d.master.length)],
    ["Lectura de valores", "Ver hoja 3 «Cómo leer los valores»."],
  ];
}

const rateText = (t: Tally) => (t.rate === null ? "—" : `${String(t.rate).replace(".", ",")} %`);

export async function masterWorkbook(d: ExportDataset, exportedBy: string): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "NeoSalud";
  wb.created = new Date();
  const sheet = (title: string, header: readonly string[], rows: readonly (readonly unknown[])[]) => {
    // Excel no admite «:» ni más de 31 caracteres en el nombre de una hoja.
    const ws = wb.addWorksheet(title.slice(0, 31), { views: [{ state: "frozen", ySplit: 1 }] });
    ws.addRow([...header]).font = { bold: true };
    for (const r of rows) ws.addRow(r.map((c) => (c === null || c === undefined ? "" : c)));
    ws.columns.forEach((col, i) => {
      const width = Math.max(header[i]?.length ?? 8, ...rows.map((r) => String(r[i] ?? "").length));
      col.width = Math.min(60, Math.max(10, width + 2));
    });
    return ws;
  };
  sheet(SHEETS[0][1], ["Campo", "Valor"], metadataRows(d, exportedBy));
  sheet(SHEETS[1][1], masterHeader(d), masterCells(d));
  sheet(SHEETS[2][1], ["Valor en la celda", "Qué significa", "Cómo tratarlo en el análisis"], HOW_TO_READ);
  sheet(
    SHEETS[3][1],
    ["Variable", "Etiqueta", "Módulo", "Tipo", "Valores permitidos / regla", "Estado"],
    dictionaryRows().map((r) => [r.key, r.label, r.module, r.type, r.domain, r.status]),
  );
  sheet(SHEETS[4][1], ["Indicador", "Resultado", "Detalle"], summaryRows(d));
  sheet(
    SHEETS[5][1],
    ["Morbilidad", "Numerador", "Denominador", "Tasa", "NA (fuera de riesgo)", "SD (deuda)"],
    rateRows(d).map(([name, t]) => [name, t.yes, t.denom, rateText(t), t.na, t.missing]),
  );
  sheet(
    SHEETS[6][1],
    ["ID", "Paciente", "Inconsistencia / Deuda", "Acción sugerida"],
    d.debt.map((r) => [r.code, r.fullName, r.issue, r.action]),
  );
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export { rateText };
