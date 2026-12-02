import { expect, test } from "@playwright/test";
import { login } from "./helpers";

// Internación por sistema (etapa 4): pestañas con su avance, «no aplica», preguntas con guardado
// automático y registros que aparecen cuando su pregunta habilitante es «Sí».

async function quickAdmission(page: import("@playwright/test").Page, weeks: string, weight: string) {
  await page.goto("/ingresos");
  const name = `RN Internación ${Date.now()}`;
  await page.getByLabel(/Nombre o «RN de …»/).fill(name);
  await page.getByLabel("EG semanas").fill(weeks);
  await page.getByLabel("Peso al nacer (g)").fill(weight);
  await page.getByRole("button", { name: "Crear y completar la ficha" }).click();
  await expect(page).toHaveURL(/\/ingreso$/);
  const url = page.url().replace(/\/ingreso$/, "/internacion");
  await page.goto(url);
  return url;
}

const yn = (page: import("@playwright/test").Page, key: string, value: "Sí" | "No") =>
  page.locator(`.field:has(#fx-${key})`).getByRole("button", { name: value, exact: true });

const tab = (page: import("@playwright/test").Page, id: string) => page.locator(`.he-tab[data-tab=${id}]`);

test("pestañas por sistema: avance, no aplica, ramas y registros habilitados", async ({ page }) => {
  test.setTimeout(90_000);
  await login(page, "planta");

  // Término: Prematurez no aplica.
  await quickAdmission(page, "39", "3300");
  await expect(tab(page, "prematurez")).toContainText("no aplica");
  await tab(page, "prematurez").click();
  await expect(page.locator(".he-body")).toContainText("No aplica a este paciente");
  await expect(page.locator(".he-tabs")).toContainText("Epicrisis y egresoal alta");

  // Prematuro extremo.
  const url = await quickAdmission(page, "27", "900");
  await expect(tab(page, "prematurez")).not.toContainText("no aplica");
  // Resumen: una tarjeta por sistema y la alerta de cronología respiratoria abierta.
  await expect(page.locator(".he-card")).toHaveCount(10);
  await expect(page.locator(".he-alert", { hasText: "Cronología respiratoria abierta" })).toBeVisible();

  // Hematología: responder baja el contador de la pestaña y guarda solo.
  await tab(page, "hemato").click();
  const before = Number(await tab(page, "hemato").locator(".tab-pend").innerText());
  await yn(page, "phototherapy", "No").click();
  await expect(tab(page, "hemato").locator(".tab-pend")).toHaveText(String(before - 1));
  await expect(page.locator("[data-panel=tx]")).toHaveCount(0);
  await yn(page, "transfusionNeeded", "Sí").click();
  await expect(page.locator("[data-panel=tx]")).toBeVisible();
  await expect(page.locator("[data-section=h-hemato] .status-pill[role=status]")).toHaveText("Guardado");

  // Respiratorio: la cronología va antes de las preguntas.
  await tab(page, "respiratorio").click();
  await expect(page).toHaveURL(/tab=respiratorio/);
  const first = page.locator(".he-body > *").first();
  await expect(first).toHaveAttribute("data-panel", "resp");

  // Persistido: al recargar la pestaña de hematología sigue respondida.
  await page.goto(`${url}?tab=hemato`);
  await expect(yn(page, "phototherapy", "No")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-panel=tx]")).toBeVisible();
});
