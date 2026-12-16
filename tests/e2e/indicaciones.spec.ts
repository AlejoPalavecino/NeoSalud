import { expect, test } from "@playwright/test";
import { login } from "./helpers";

// Corte 2 de docs/13: «Respiratorio» se suma sin soporte registrado (PED-23), «Soporte a indicar»
// elige el bloque sin tocar la cronología (D25) y la sección 6 sale con guiones y bloques 6.N (PED-24).

test("indicaciones: Respiratorio sin soporte, bloque elegido y numeración 6.N", async ({ page }) => {
  test.setTimeout(90_000);
  await login(page, "planta");
  await page.goto("/ingresos");
  await page.getByLabel(/Nombre o «RN de …»/).fill(`RN Indicaciones ${Date.now()}`);
  await page.getByLabel("EG semanas").fill("33");
  await page.getByLabel("Peso al nacer (g)").fill("1900");
  await page.locator("#np-sector").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Crear y completar la ficha" }).click();
  await expect(page).toHaveURL(/\/ingreso$/);

  const resp = page.getByRole("button", { name: "+ Respiratorio", exact: true });
  await expect(resp).toBeEnabled();
  await resp.click();
  await expect(resp).toHaveAttribute("aria-pressed", "true");
  const select = page.locator("#ind-resp-block");
  await expect(select.locator("option").first()).toHaveText("Sin elegir (queda «_____» para completar)");
  await expect(page.locator("#ind-resp-why")).toContainText("deja la modalidad para completar");
  await select.selectOption({ label: "CNAF" });
  await expect(page.locator("#ind-resp-why")).toContainText("«CNAF» (elegido acá");

  await page
    .getByRole("button", { name: /Generar/ })
    .first()
    .click();
  const text = page.locator(".draft-textarea");
  await expect(text).toHaveValue(/6\. INDICACIONES DE INGRESO · Modelo .+ \+ Respiratorio\n6\.1 .+:\n- /);
  await expect(text).toHaveValue(/\n6\.\d+ Soporte respiratorio · CNAF:\n- /);
  await expect(text).not.toHaveValue(/Modalidad a indicar/);

  // Quitar «Respiratorio» descarta el bloque elegido.
  await resp.click();
  await expect(resp).toHaveAttribute("aria-pressed", "false");
  await expect(select).toHaveCount(0);
  await resp.click();
  await expect(page.locator("#ind-resp-block")).toHaveValue("");
});
