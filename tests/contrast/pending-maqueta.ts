import { expect } from "vitest";
import { ALL_FIELDS } from "@/clinical-schema";

// Cambios de la maqueta que esperan la validación del médico y todavía no están en el producto
// (docs/14 PED-42, tablero maqueta-pedidos-reunion-diciembre, TASK-011; docs/15 PED-50 a PED-54, tablero
// maqueta-respuestas-medico-diciembre, TASK-007). Se descuentan con nombre propio y todo lo demás se
// sigue comparando igual. Al llevarlos a src/ se borra
// este archivo: assertStillPending falla para que no quede tapando diferencias.

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Columnas de las pesquisas que solo existen en la maqueta. */
export const NEW_FIELDS = [
  "screenFeiDate",
  "screenFeiNote",
  "screenOeaDate",
  "screenOeaNote",
  "screenAbr",
  "screenAbrDate",
  "screenAbrNote",
  "screenFeiExt",
];
/** Rótulos de columnas que cambiaron en la maqueta (docs/15 PED-53). */
const OLD_LABELS: Record<string, string> = {
  screenFei: "Pesquisa endócrino-metabólica (FEI)",
  screenOea: "Otoemisiones acústicas (OEA)",
};
/** Pesquisas que la maqueta mudó del egreso a «Prematurez y screening». */
const MOVED_FIELDS = ["screenFei", "screenOea"];
export const SCREENING_SECTION = "h-screening";

export function assertStillPending() {
  const inProduct = ALL_FIELDS.map((x: any) => x.field?.key ?? x.f?.key ?? x.key);
  expect(inProduct, "ALL_FIELDS expone las claves").toContain("screenFei");
  expect(
    inProduct.filter((k: string) => NEW_FIELDS.includes(k)),
    "el producto ya tiene las pesquisas: borrar pending-maqueta.ts",
  ).toEqual([]);
}

/** Exportación de la maqueta sin las columnas nuevas y con FEI y OEA en su lugar anterior. */
export function exportWithoutPending(table: {
  headers: [string, string][];
  rows: unknown[][];
  derived: any;
}) {
  const keys = table.headers.map((h) => h[0]);
  const order = keys.map((_, i) => i).filter((i) => ![...NEW_FIELDS, ...MOVED_FIELDS].includes(keys[i]!));
  const at = order.findIndex((i) => keys[i] === "screenOximetry");
  order.splice(at, 0, ...MOVED_FIELDS.map((k) => keys.indexOf(k)));
  return {
    derived: table.derived,
    headers: order.map((i): [string, string] => [keys[i]!, OLD_LABELS[keys[i]!] ?? table.headers[i]![1]]),
    rows: table.rows.map((r) => order.map((i) => r[i])),
  };
}

/**
 * Velocidades de talla y CC: el producto divide por los días desde el control anterior aunque ese control
 * no traiga la medida, y la infla. La maqueta ya lo corrige (docs/15 PED-52). Se comparan las de peso.
 */
export const weightVelocities = (rows: Record<string, any>) =>
  Object.fromEntries(
    Object.entries(rows).map(([id, v]) => [id, { gkgd: v.gkgd ?? null, gweek: v.gweek ?? null }]),
  );

/** Ingreso del producto sin los códigos de los diagnósticos, que la maqueta ya no pone en el texto (PED-54). */
export function admissionWithoutCodes(text: string) {
  const title = "5. DIAGNÓSTICOS DE INGRESO (SNOMED CT · CIE-10)";
  expect(text, "el producto ya no pone los códigos: borrar admissionWithoutCodes").toContain(title);
  return text
    .replace(title, "5. DIAGNÓSTICOS DE INGRESO")
    .replace(/^(\d+\. .+?) · SNOMED CT [^·\n]+ · CIE-10 [^·\n]+$/gm, "$1");
}

/** Epicrisis de la maqueta con los nombres anteriores de las pesquisas y sin la ampliada (PED-53). */
export const epicrisisWithOldNames = (text: string) =>
  text.replace(
    /^Pesquisas: endocrino-metabólica (.+?)(?: · ampliada [^·]+)? · EOA (.+)$/m,
    "Pesquisas: FEI $1 · OEA $2",
  );

/** Hoja de indicaciones del producto sin el aviso de formato provisorio, que la maqueta ya no lleva (PED-51). */
export function sheetWithoutPending(sheet: string | null) {
  if (sheet === null) return null;
  const notice = "Formato provisorio · A confirmar: se reemplaza por el modelo del servicio.\n";
  expect(sheet, "el producto ya usa la hoja del servicio: borrar sheetWithoutPending").toContain(notice);
  return sheet.replace(notice, "");
}

/** El halo está en desuso: la maqueta ya no lo nombra junto al oxígeno libre (PED-50). */
export const withoutHalo = <T>(value: T) => (value === "Oxígeno libre / halo" ? "Oxígeno libre" : value) as T;
/* eslint-enable @typescript-eslint/no-explicit-any */
