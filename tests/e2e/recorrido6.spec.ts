import ExcelJS from "exceljs";
import { expect, test } from "@playwright/test";
import { computeStatistics, filterCohort, type StatsFilters } from "../../src/clinical-engine/statistics";
import { prepareLikeApp } from "../contrast/maqueta";
import { maqueta, preparedPatients, toRecord } from "../contrast/records";
import { login, nativeSelect } from "./helpers";

// Recorrido 6 de docs/02: la jefatura filtra la cohorte por período de ingreso y peso, lee cada tasa
// con su denominador y separa «fuera de riesgo» de «dato pendiente», previsualiza el Excel Maestro y lo
// descarga. Los números se calculan con el motor sobre los pacientes ficticios de la maqueta a la fecha
// de hoy, como la pantalla (el motor está contrastado con la maqueta en tests/contrast). Los pacientes
// que crean otros recorridos quedan fuera del período o del peso elegidos.

/* eslint-disable @typescript-eslint/no-explicit-any */
const FILTER = { from: "2026-09-01", to: "2026-11-22", weightGroup: "<1500" } satisfies StatsFilters;
const TODAY = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" });
const records = preparedPatients().map((p) => toRecord(prepareLikeApp(maqueta, p)));
const cohort = filterCohort(records, FILTER);
const st: any = computeStatistics(cohort, {}, TODAY);
const ROWS: [string, string][] = [
  ["DBP (en < 32 sem)", "dbp"],
  ["ROP (cualquier estadio, en riesgo)", "ropAny"],
  ["ROP grave o tratada", "ropSevere"],
  ["HIV (cualquier grado)", "hivAny"],
  ["HIV grado III–IV", "hivSevere"],
  ["Enterocolitis necrotizante (NEC)", "nec"],
  ["Ductus arterioso persistente (DAP)", "dap"],
  ["Sepsis precoz (< 72 h)", "earlySepsis"],
  ["Sepsis tardía (> 72 h)", "lateSepsis"],
  ["IAAS (cualquier foco)", "iaas"],
];
const tally = (t: any) => (t.denom ? `${t.yes}/${t.denom} (${t.rate}%)` : "Sin evaluables");

test("recorrido 6: estadísticas filtradas, fuera de riesgo contra dato pendiente y Excel Maestro", async ({
  page,
}) => {
  // La prueba no es trivial: la DBP tiene bebés fuera de riesgo y datos pendientes a la vez.
  expect(st.dbp.na).toBeGreaterThan(0);
  expect(st.dbp.missing).toBeGreaterThan(0);

  await login(page, "jefatura");
  await page.goto("/estadisticas");
  await nativeSelect(page, "Período de ingreso").selectOption("custom");
  await page.getByLabel("Desde").fill(FILTER.from);
  await page.getByLabel("Desde").blur();
  await expect(page).toHaveURL(/from=2026-09-01/);
  await page.getByLabel("Hasta").fill(FILTER.to);
  await page.getByLabel("Hasta").blur();
  await expect(page).toHaveURL(/to=2026-11-22/);
  await nativeSelect(page, "Peso al nacer").selectOption("<1500");
  await expect(page).toHaveURL(/wt=/);

  await expect(page.locator(".stats-cohort")).toContainText(`Cohorte: ${cohort.length} de`);
  await expect(page.getByRole("button", { name: "Quitar filtro < 1.500 g" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Quitar filtro Ingresos 01/09/2026 – 22/11/2026" }),
  ).toBeVisible();

  for (const [label, key] of ROWS) {
    const t = st[key];
    const row = page.locator(`tr[data-indicator="${label}"]`);
    await expect(row.locator("td").nth(1)).toHaveText(tally(t));
    await expect(row).toContainText(`Sí: ${t.yes}`);
    await expect(row).toContainText(`No: ${t.no}`);
    if (t.missing) await expect(row).toContainText(`Dato pendiente: ${t.missing}`);
    else await expect(row).not.toContainText("Dato pendiente");
    if (t.na) await expect(row).toContainText(`Fuera de riesgo: ${t.na}`);
    else await expect(row).not.toContainText("Fuera de riesgo");
  }

  // Vista previa del Excel Maestro y descarga.
  await page.getByRole("link", { name: "Exportar" }).first().click();
  await expect(page).toHaveURL(/\/exportar/);
  await page.getByRole("tab", { name: "6. Tasas de morbilidad" }).click();
  await expect(page).toHaveURL(/hoja=tasas/);
  await expect(page.locator(".table-wrap table")).toContainText("NA (fuera de riesgo)");
  await expect(page.locator(".table-wrap table")).toContainText("SD (deuda)");

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Descargar Excel Maestro" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.xlsx$/);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(await file.path());
  expect(wb.worksheets.map((w) => w.name)).toEqual([
    "1. Metadatos",
    "2. Base maestra",
    "3. Cómo leer los valores",
    "4. Diccionario de datos",
    "5. Resumen estadístico",
    "6. Tasas de morbilidad",
    "7. Errores y deuda de registro",
  ]);
  expect(wb.getWorksheet("2. Base maestra")!.rowCount).toBeGreaterThan(30);
});
/* eslint-enable @typescript-eslint/no-explicit-any */
