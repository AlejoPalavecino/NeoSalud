import { expect, test } from "@playwright/test";
import { generate } from "otplib";
import { DEMO_PASSWORD, DEMO_TOTP_SECRET } from "../../prisma/demo-users";
import { login } from "./helpers";

// Mi guardia (odd/tasks/guardia-serena.md, TASK-004): desde el Inicio se completa y se firma el ingreso
// de un bebé sin abrir la ficha, por los mismos caminos que la ficha (dato único, mismas validaciones).
// Requiere la cohorte ficticia cargada (pnpm db:seed).

test("Mi guardia: Saltar pasa al pendiente siguiente", async ({ page }) => {
  await login(page, "planta");
  await page.goto("/inicio");
  const items = page.locator(".guard-item");
  expect(await items.count()).toBeGreaterThan(1);
  await expect(items.nth(0)).toHaveAttribute("aria-current", "true");
  await page.locator(".guard-foot").getByRole("link", { name: "Saltar" }).click();
  await expect(items.nth(1)).toHaveAttribute("aria-current", "true");
  await expect(page.locator(".guard-panel .guard-band h2")).toHaveText(
    (await items.nth(1).locator("strong").innerText()).trim(),
  );
});

test("Mi guardia: completar y firmar un ingreso sin salir del Inicio", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, "planta");
  await page.goto("/ingresos");
  const name = `RN Guardia E2E ${Date.now()}`;
  await page.getByLabel(/Nombre o «RN de …»/).fill(name);
  await page.getByLabel("EG semanas").fill("39");
  await page.getByLabel("Peso al nacer (g)").fill("3300");
  await page.getByRole("button", { name: "Crear y completar la ficha" }).click();
  await expect(page).toHaveURL(/\/ingreso$/);
  const code = new URL(page.url()).pathname.split("/")[2]!;

  // Completar: solo los datos núcleo que faltan, con el desplegable propio.
  await page.goto("/inicio");
  const tray = page.getByRole("region", { name: "Pendientes de la guardia" });
  await tray.locator(".guard-item", { hasText: name }).filter({ hasText: "Completar" }).click();
  await expect(page).toHaveURL(new RegExp(`p=fill%3A${code}`));
  const panel = page.locator(".guard-panel");
  await expect(panel.locator(".guard-band h2")).toHaveText(name);
  await expect(panel.getByRole("heading", { name: "Completar ingreso" })).toBeVisible();
  const status = panel.locator(".guard-note[role=status]");
  const before = Number((await status.innerText()).match(/\d+/)![0]);
  const chagas = panel.getByRole("button", { name: /^Chagas/ });
  await expect(chagas).toHaveText("Sin responder");
  await chagas.click();
  await page.getByRole("option", { name: "No reactiva" }).click();
  await expect(chagas).toHaveText("No reactiva");
  await expect(chagas).toBeFocused();
  await expect(status).toContainText(before - 1 === 1 ? "Queda 1 dato" : `Quedan ${before - 1} datos`);
  // «Guardar y seguir» espera el guardado y pasa al pendiente siguiente.
  await panel.getByRole("button", { name: /^Guardar/ }).click();
  await page.waitForURL((u) => u.searchParams.get("p") !== `fill:${code}`);
  // Dato único: lo cargado en Mi guardia es lo que muestra la ficha.
  await page.goto(`/pacientes/${code}/ingreso`);
  await expect(page.locator("#fx-chagas")).toHaveValue("No reactiva");

  // Firmar: con el borrador sin generar, dice qué falta y no ofrece firmar.
  await page.goto(`/inicio?p=${encodeURIComponent(`adm:${code}`)}`);
  await expect(panel.getByRole("heading", { name: "Firmar ingreso" })).toBeVisible();
  await expect(panel.locator(".guard-checks .is-todo").first()).toBeVisible();
  await expect(panel.getByRole("button", { name: "Firmar ingreso" })).toHaveCount(0);
  await expect(panel.getByRole("link", { name: "Abrir la ficha para prepararlo" })).toHaveAttribute(
    "href",
    `/pacientes/${code}/ingreso`,
  );

  // Se prepara en la ficha (diagnóstico SNOMED, borrador sin espacios) y se firma desde Mi guardia.
  await page.goto(`/pacientes/${code}/ingreso`);
  await page.locator("#dx-search-input").fill("P22.0");
  await page.locator(".combo-option").first().click();
  await expect(page.locator(".dx-row")).toHaveCount(1);
  await page.getByRole("button", { name: "Generar borrador" }).click();
  const draft = page.locator(".draft-textarea");
  await expect(draft).toHaveValue(/INGRESO · UNIDAD DE NEONATOLOGÍA/);
  await draft.fill((await draft.inputValue()).replaceAll("_____", "sin hallazgos (prueba)"));
  await expect(page.locator(".draft-sheet-head")).toContainText("Guardado");

  await page.goto(`/inicio?p=${encodeURIComponent(`adm:${code}`)}`);
  await expect(panel.locator(".guard-checks .is-ok")).toHaveCount(4);
  await expect(panel.locator(".guard-checks .is-todo")).toHaveCount(0);
  await panel.getByRole("button", { name: "Firmar ingreso" }).click();
  await page.getByLabel("Contraseña").fill(DEMO_PASSWORD);
  await page.getByLabel("Código del teléfono").fill(await generate({ secret: DEMO_TOTP_SECRET }));
  await page.getByRole("button", { name: "Firmar", exact: true }).click();
  await expect(tray.locator(".guard-item", { hasText: name }).filter({ hasText: "Firmar" })).toHaveCount(0);
  await page.goto(`/pacientes/${code}/ingreso`);
  await expect(page.locator(".banner-ok", { hasText: "validado por" })).toContainText("Dra. Paula Planta");
  await expect(page.locator(".history-id .status-pill")).toHaveText("Hospitalizado");
});

test("Mi guardia: la Dirección ve los pendientes pero no carga ni firma", async ({ page }) => {
  await login(page, "direccion");
  await page.goto("/inicio");
  const panel = page.locator(".guard-panel");
  const fill = page.locator(".guard-item").filter({ hasText: "Completar" }).first();
  await fill.click();
  await expect(panel.getByRole("heading", { name: "Completar ingreso" })).toBeVisible();
  await expect(panel.locator(".guard-fields .dd-btn").first()).toBeDisabled();
  await expect(panel.getByRole("button", { name: /^Guardar/ })).toHaveCount(0);
  await page.locator(".guard-item").filter({ hasText: "Firmar" }).first().click();
  await expect(panel.getByRole("button", { name: /^Firmar/ })).toHaveCount(0);
  await expect(panel).toContainText("no carga datos ni firma documentos");
});
