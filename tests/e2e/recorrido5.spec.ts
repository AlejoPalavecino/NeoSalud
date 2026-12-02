import ExcelJS from "exceljs";
import { expect, test, type Page } from "@playwright/test";
import { IMPORT_COLUMNS } from "../../src/server/imports/columns";
import { login } from "./helpers";

// Recorrido 5 de docs/02: importar una planilla igual al lote de ejemplo de la maqueta (una alta nueva,
// una actualización verificada por los 3 identificadores y un conflicto de sexo bloqueado), aprobar
// por fila y confirmar. Todos los datos son ficticios. La HC nueva cambia en cada corrida.

const HEADERS = IMPORT_COLUMNS.map((c) => c.header);

async function sheet(rows: (string | number)[][]) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Pacientes");
  ws.addRow(HEADERS);
  for (const r of rows) ws.addRow(r);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

async function upload(page: Page, buffer: Buffer) {
  await page.goto("/importar");
  await page.getByLabel("Planilla .xlsx").setInputFiles({
    name: "censo_neonatologia_semana47.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer,
  });
  await page.getByRole("button", { name: "Subir y validar" }).click();
  await page.waitForURL(/\/importar\?lote=/);
}

const row = (page: Page, n: number) => page.locator(`tr[data-row="${n}"]`);

test("recorrido 5: planilla con alta, actualización verificada y bloqueo por 3 identificadores", async ({
  page,
}) => {
  await login(page, "guardia");
  await page.goto("/importar");

  // Plantilla oficial .xlsx.
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Descargar plantilla .xlsx" }).click();
  const tpl = new ExcelJS.Workbook();
  await tpl.xlsx.readFile(await (await download).path());
  expect((tpl.getWorksheet("Pacientes")!.getRow(1).values as string[]).slice(1)).toEqual(HEADERS);

  // Un formato que no es .xlsx se rechaza sin crear lote.
  await page.getByLabel("Planilla .xlsx").setInputFiles({
    name: "censo.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("hc,nombre\n"),
  });
  await page.getByRole("button", { name: "Subir y validar" }).click();
  await expect(page.locator(".banner-danger")).toHaveText("Solo se aceptan planillas Excel .xlsx");

  const hc = `HC-E2E-${Date.now()}`;
  const name = `RN Ficticio Importado ${hc.slice(-5)}`;
  // Edad materna distinta de la actual de NEO-2026-000004 (si coincide, la fila queda «Sin cambios»).
  let age = 20 + (Math.floor(Date.now() / 1000) % 20);
  const rows = () => [
    [hc, name, "Madre Ficticia", "F", "21/11/2026", 36, 4, 2640, "Intermedios", "", "", ""],
    ["HC-91355", "Lucas Pereyra", "", "M", "22/11/2026", "", "", "", "", "", "36,7", age],
    ["HC-91204", "Mateo Cabrera", "", "F", "18/11/2026", 38, 4, 3280, "UCIN", "", "", ""],
  ];
  await upload(page, await sheet(rows()));
  if (await row(page, 3).getByText("Sin cambios").isVisible()) {
    await page.getByRole("button", { name: "Descartar lote" }).click();
    await page.waitForURL(/\/importar$/);
    age = age === 39 ? 20 : age + 1;
    await upload(page, await sheet(rows()));
  }

  await expect(page.locator(".panel-sub")).toContainText("3 filas · 1 bloqueada(s)");
  await expect(row(page, 2)).toContainText("Nuevo ingreso");
  await expect(row(page, 2)).toContainText("Quedan sin responder: Fecha de ingreso");
  await expect(row(page, 3)).toContainText("Actualización");
  await expect(row(page, 3)).toContainText("Sexo OK");
  await expect(row(page, 3)).toContainText("F. Nac OK");
  await expect(row(page, 3).getByRole("list", { name: "Archivo contra valor actual" })).toContainText(
    `Edad materna (años): `,
  );
  await expect(row(page, 3)).toContainText(`→ ${age}`);
  await expect(row(page, 4)).toContainText("Bloqueado 3-ID");
  await expect(row(page, 4)).toContainText("Sexo No coincide");
  await expect(row(page, 4)).toContainText("No se puede aprobar");
  await expect(page.getByRole("button", { name: "Confirmar lote (0)" })).toBeDisabled();

  await page.getByRole("button", { name: "Aprobar fila 2" }).click();
  await expect(page.getByRole("button", { name: "Aprobar fila 2" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Aprobar fila 3" }).click();
  await page.getByRole("button", { name: "Confirmar lote (2)" }).click();
  await expect(page.locator(".banner-ok")).toContainText("1 alta(s) y 1 actualización(es)");
  await expect(row(page, 3).getByRole("link", { name: "Actualizado NEO-2026-000004" })).toBeVisible();

  // El alta quedó como ingreso incompleto, con lo vacío sin responder.
  await row(page, 2)
    .getByRole("link", { name: /^Creado NEO-/ })
    .click();
  await expect(page.locator(".history-name")).toHaveText(name);
  await expect(page.locator("#fx-birthWeight")).toHaveValue("2640");
  await expect(page.locator("#fx-admitDate")).toHaveValue("");

  // La actualización verificada completó la edad materna de la ficha existente.
  await page.goto("/pacientes/NEO-2026-000004/ingreso");
  await expect(page.locator("#fx-maternalAge")).toHaveValue(String(age));
});
