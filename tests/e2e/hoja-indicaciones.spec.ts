import { expect, test } from "@playwright/test";
import { login } from "./helpers";

// Hoja de indicaciones editable (docs/17 PED-59): se arma con el ingreso, se edita en el mismo recuadro
// con la dosis final propuesta, se guarda sola y se descarga; el texto del ingreso no cambia.

test("hoja de indicaciones: dosis final, vía, horarios y PHP, guardados sin tocar el ingreso", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await login(page, "planta");
  await page.goto("/ingresos");
  await page.getByLabel(/Nombre o «RN de …»/).fill(`RN Hoja ${Date.now()}`);
  await page.getByLabel("EG semanas").fill("33");
  await page.getByLabel("Peso al nacer (g)").fill("2000");
  await page.locator("#np-sector").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Crear y completar la ficha" }).click();
  await expect(page).toHaveURL(/\/ingreso$/);
  const code = decodeURIComponent(page.url().split("/").at(-2)!);

  const open = page.getByRole("button", { name: "Editar y descargar la hoja" });
  await expect(open).toBeDisabled();
  await page
    .getByRole("button", { name: /Generar/ })
    .first()
    .click();
  const draft = page.locator(".draft-textarea");
  await expect(draft).toHaveValue(/6\. INDICACIONES DE INGRESO/);
  const admission = await draft.inputValue();
  await expect(open).toBeEnabled();
  await open.click();

  const dialog = page.getByRole("dialog", { name: "Hoja de indicaciones" });
  const status = dialog.locator(".sheet-status");
  await expect(dialog.locator(".sheet-todo")).toContainText("Antes de descargar, falta:");
  const blanks = await dialog
    .locator(".sheet-in")
    .evaluateAll((els) =>
      els.findIndex(
        (e) =>
          /^Medicación \d+: medicación$/.test(e.getAttribute("aria-label")!) &&
          !(e as HTMLInputElement).value,
      ),
    );
  expect(blanks).toBeGreaterThan(-1);
  const row = (await dialog.locator(".sheet-in").nth(blanks).getAttribute("aria-label"))!.split(":")[0]!;

  // Un antibiótico, como lo pidió el médico: droga, dosis final, vía e intervalo.
  await dialog.getByLabel(`${row}: medicación`).fill("Ampicilina");
  await dialog.getByLabel(`${row}: cada (h)`).fill("8");
  await dialog.getByLabel(`${row}: vía`).selectOption("IV");
  await dialog.getByLabel(`${row}: dosis / detalle`).fill("100 mg/kg/día");
  await dialog.getByLabel(`${row}: dosis / detalle`).press("Tab");
  await dialog.getByRole("button", { name: "Usar 66,67 mg" }).click();
  await expect(dialog.getByLabel(`${row}: dosis / detalle`)).toHaveValue("66,67 mg (100 mg/kg/día)");
  await dialog.getByRole("checkbox", { name: `${row} a las 6 h`, exact: true }).click();
  for (const h of [6, 14, 22])
    await expect(dialog.getByRole("checkbox", { name: `${row} a las ${h} h`, exact: true })).toBeChecked();

  // PHP: el caso del médico, 2 kg a 60 ml/kg/día con dextrosa al 10 %.
  await dialog.getByText("Calcular el PHP con el peso").click();
  await dialog.getByRole("spinbutton", { name: "Aporte" }).fill("60");
  await dialog.getByRole("spinbutton", { name: "Dextrosa" }).fill("10");
  await dialog.getByRole("spinbutton", { name: "Preparar" }).fill("200");
  await dialog.getByRole("button", { name: "Pasar a PHP2" }).click();
  await expect(dialog.getByLabel("PHP2: indicación")).toHaveValue(/^Dextrosa 10 %, 200 ml, a 5 ml\/h, IV/);
  await expect(status).toHaveText("Guardado");
  await expect(dialog.locator(".sheet-foot")).toContainText("Editada el");

  // Lo descargado es lo editado.
  const url = `/api/pacientes/${encodeURIComponent(code)}/indicaciones?formato=`;
  const html = await (await page.request.get(`${url}html`)).text();
  for (const t of ["Ampicilina", "66,67 mg (100 mg/kg/día)", "a 5 ml/h, IV"]) expect(html).toContain(t);
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Descargar Word" }).click();
  expect((await download).suggestedFilename()).toBe(`${code}-indicaciones-borrador.docx`);

  // Se cierra, se vuelve a abrir y sigue ahí; el ingreso no cambió.
  await dialog.getByLabel(`${row}: observaciones`).fill("Escrito antes de cerrar con Escape");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(draft).toHaveValue(admission);
  await open.click();
  await expect(dialog.getByLabel(`${row}: medicación`)).toHaveValue("Ampicilina");
  await expect(dialog.getByLabel(`${row}: observaciones`)).toHaveValue("Escrito antes de cerrar con Escape");

  // Volver a traer del ingreso pide confirmar.
  await dialog.getByRole("button", { name: "Volver a traer las indicaciones del ingreso" }).click();
  await dialog.getByRole("button", { name: "Sí, volver a traer" }).click();
  await expect(dialog.getByLabel(`${row}: medicación`)).toHaveValue("");
  await expect(dialog.locator(".sheet-foot")).toHaveCount(0);
});

test("hoja de indicaciones: enfermería la ve y la descarga, sin editar", async ({ page }) => {
  await login(page, "enfermeria");
  // Caso del seed con el ingreso firmado y todavía internado.
  await page.goto("/pacientes/NEO-2026-000002/ingreso");
  await page.getByRole("button", { name: "Ver y descargar la hoja" }).click();
  const dialog = page.getByRole("dialog", { name: "Hoja de indicaciones" });
  await expect(dialog.getByText("INDICACIONES MÉDICAS DE NEONATOLOGÍA")).toBeVisible();
  await expect(dialog.locator(".sheet-in, .sheet-hour, .sheet-add")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Descargar PDF" })).toBeEnabled();
});
