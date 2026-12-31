import { expect, test } from "@playwright/test";
import { login } from "./helpers";

// Autoguardado por sección: la respuesta de una sección no pisa lo que se acaba de escribir en otra que
// todavía no se guardó.

test("escribir en una sección y enseguida en otra conserva los dos datos", async ({ page }) => {
  await login(page, "planta");
  await page.goto("/ingresos");
  await page.getByLabel(/Nombre o «RN de …»/).fill(`RN Guardado ${Date.now()}`);
  await page.getByLabel("EG semanas").fill("38");
  await page.getByLabel("Peso al nacer (g)").fill("3100");
  await page.getByRole("button", { name: "Crear y completar la ficha" }).click();
  await expect(page).toHaveURL(/\/ingreso$/);

  const first = page.locator("#fx-maternalAge");
  const second = page.locator("#fx-apgar1");
  // La espera de guardado es de 800 ms: el segundo dato entra justo antes de que se mande la primera sección.
  await first.fill("31");
  await page.waitForTimeout(650);
  await second.fill("8");
  const saved = page.locator("details.form-section .status-pill[role=status]", { hasText: "Guardado" });
  await expect(saved).toHaveCount(2);
  await expect(second).toHaveValue("8");
  await page.reload();
  await expect(first).toHaveValue("31");
  await expect(second).toHaveValue("8");
});
