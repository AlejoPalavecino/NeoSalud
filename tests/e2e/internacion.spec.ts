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

test("cronologías: agregar, avisos con «Ir al registro», editar, cobertura y eliminar", async ({ page }) => {
  test.setTimeout(90_000);
  await login(page, "planta");
  const url = await quickAdmission(page, "28", "1000");
  await page.goto(`${url}?tab=respiratorio`);
  const resp = page.locator("[data-panel=resp]");
  await expect(resp.locator(".empty-state")).toContainText("Sin registros");
  await expect(resp.locator(".banner-warn")).toContainText("incompleta");

  // Alta sin modalidad: se guarda y queda el aviso para completarla.
  await resp.getByRole("button", { name: "Agregar cambio" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator("#tlf-event")).toHaveValue("Inicio de soporte");
  await dialog.getByRole("button", { name: "Guardar" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(resp.locator(".tl-issues")).toContainText("falta elegir la modalidad");
  await expect(resp.locator("tbody tr")).toHaveCount(1);

  // «Ir al cambio» abre el editor; los campos dependen de la modalidad.
  await resp.getByRole("button", { name: "Ir al cambio" }).first().click();
  await dialog.getByRole("radio", { name: "CPAP CPAP continuo" }).click();
  await expect(dialog.locator("#tlf-peep")).toBeVisible();
  await expect(dialog.locator("#tlf-flow")).toHaveCount(0);
  await dialog.locator("#tlf-fio2").fill("40");
  await dialog.locator("#tlf-peep").fill("6");
  await dialog.getByRole("button", { name: "Guardar" }).click();
  await expect(resp.locator(".tl-issues")).toHaveCount(0);
  await expect(resp.locator("tbody tr").first()).toContainText("CPAP continuo");
  await expect(resp.locator("tbody tr").first()).toContainText("PEEP 6");
  await expect(resp.locator(".derived-strip")).toContainText("CPAP");

  // Cobertura completa al corte.
  await resp.getByRole("button", { name: "Completa al corte" }).click();
  await expect(resp.locator(".banner-warn")).toHaveCount(0);
  await page.reload();
  await expect(page.locator("[data-panel=resp] .banner-warn")).toHaveCount(0);

  // Catéter: el retiro anterior a la instalación se rechaza; luego se elimina con confirmación.
  await page.goto(`${url}?tab=accesos`);
  const cath = page.locator("[data-panel=cath]");
  await cath.getByRole("button", { name: "Agregar catéter" }).click();
  await dialog.locator("#tlf-type").selectOption("CVU");
  const insert = await dialog.locator("#tlf-insertDate").inputValue();
  const before = new Date(Date.parse(insert) - 86_400_000).toISOString().slice(0, 10);
  await dialog.locator("#tlf-removeDate").fill(before);
  await dialog.getByRole("button", { name: "Guardar" }).click();
  await expect(dialog.getByRole("alert")).toContainText("anterior a la de instalación");
  await dialog.locator("#tlf-removeDate").fill("");
  await dialog.getByRole("button", { name: "Guardar" }).click();
  await expect(cath.locator("tbody tr")).toHaveCount(1);
  await expect(cath.locator("tbody tr")).toContainText("En uso");
  await cath.getByRole("button", { name: "Editar" }).click();
  await dialog.getByRole("button", { name: "Eliminar" }).click();
  await dialog.getByRole("button", { name: "Confirmar eliminación" }).click();
  await expect(cath.locator(".empty-state")).toContainText("Sin registros");
});
