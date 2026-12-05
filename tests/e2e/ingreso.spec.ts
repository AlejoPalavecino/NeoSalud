import { expect, test } from "@playwright/test";
import { generate } from "otplib";
import { DEMO_PASSWORD, DEMO_TOTP_SECRET } from "../../prisma/demo-users";
import { login, nativeSelect } from "./helpers";

// Recorrido 2 de docs/02: ingreso rápido → ramas → Kaiser → diagnóstico → borrador → desfasaje →
// regenerar → completar examen → firmar con 2FA → PDF → enmienda.

test("recorrido 2: ficha de ingreso completa hasta la firma y el PDF", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, "planta");
  await page.goto("/ingresos");
  const name = `RN Recorrido 2 ${Date.now()}`;
  await page.getByLabel(/Nombre o «RN de …»/).fill(name);
  await nativeSelect(page, "Sexo").selectOption("F");
  await page.getByLabel("EG semanas").fill("39");
  await page.getByLabel("EG días").fill("1");
  await page.getByLabel("Peso al nacer (g)").fill("3300");
  await page.getByRole("button", { name: "Crear y completar la ficha" }).click();
  await expect(page).toHaveURL(/\/ingreso$/);
  await expect(page.locator("details.form-section")).toHaveCount(6);

  // Ramas: reanimación abre maniobras; cerrarla las descarta y lo avisa.
  await page.locator("#fx-resuscitation").selectOption("Sí");
  await page.locator("#fx-adrenaline").selectOption("Sí");
  await page.locator("#fx-adrenalineDoses").fill("1");
  await expect(page.locator("[data-section=recepcion] .status-pill[role=status]")).toHaveText("Guardado");
  await page.locator("#fx-resuscitation").selectOption("No");
  await expect(page.locator(".banner[role=alert]").first()).toContainText("Número de dosis de adrenalina");
  await expect(page.locator("#fx-adrenalineDoses")).toHaveCount(0);

  // Casillas: diabetes abre su bloque; «Sin patología» desmarca las demás.
  const embarazo = page.locator("details[data-section=embarazo]");
  await embarazo.locator(".check-item", { hasText: "Diabetes" }).click();
  await expect(embarazo.locator(".sub-block-title", { hasText: "Diabetes materna" })).toBeVisible();
  await embarazo.locator(".check-item", { hasText: "Sin patología" }).click();
  await expect(embarazo.locator(".sub-block-title", { hasText: "Diabetes materna" })).toHaveCount(0);

  // Kaiser con los datos del parto.
  await page.locator("#fx-rpoHours").fill("4");
  await page.locator("#fx-maternalMaxTemp").fill("37,8");
  await page.locator("#fx-gbs").selectOption("Negativo");
  await page.locator("#fx-maternalAbx").selectOption("Sin ATB o < 2 h");
  await page.locator("#fx-examStatus").selectOption("Buen aspecto");
  await expect(
    page.locator(".calc-box", { hasText: "Kaiser" }).locator(".status-pill").first(),
  ).toContainText("Al nacer");

  // Diagnóstico del catálogo con SNOMED CT.
  await page.locator("#dx-search-input").fill("P22.0");
  await page.locator(".combo-option").first().click();
  await expect(page.locator(".dx-row")).toHaveCount(1);

  // Borrador, examen físico, desfasaje y regeneración.
  await page.getByRole("button", { name: "Generar borrador" }).click();
  const draft = page.locator(".draft-textarea");
  await expect(draft).toHaveValue(/INGRESO · UNIDAD DE NEONATOLOGÍA/);
  await expect(page.locator(".banner-warn", { hasText: "Quedan campos pendientes" })).toBeVisible();
  await draft.fill((await draft.inputValue()).replaceAll("_____", "sin hallazgos (prueba)"));
  await expect(page.locator(".draft-sheet-head")).toContainText("Guardado");
  await page.locator("#fx-birthWeight").fill("3350");
  const stale = page.locator(".banner-warn", { hasText: "desfasado" });
  await expect(stale).toContainText("3300 → 3350");
  await stale.getByRole("button", { name: "Regenerar borrador" }).click();
  await expect(draft).toHaveValue(/3\.350 g/);
  await expect(draft).toHaveValue(/sin hallazgos \(prueba\)/);

  // Firma con contraseña y código del teléfono.
  await page.getByRole("button", { name: "Validar ingreso" }).click();
  await page.getByLabel("Contraseña").fill(DEMO_PASSWORD);
  await page.getByLabel("Código del teléfono").fill(await generate({ secret: DEMO_TOTP_SECRET }));
  await page.getByRole("button", { name: "Firmar", exact: true }).click();
  await expect(page.locator(".banner-ok", { hasText: "validado por" })).toContainText("Dra. Paula Planta");
  await expect(page.locator(".history-id .status-pill")).toHaveText("Hospitalizado");
  await expect(draft).toHaveAttribute("readonly", "");

  // PDF.
  const href = await page.getByRole("link", { name: "Vista impresión (PDF)" }).getAttribute("href");
  const pdf = await page.request.get(href!);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");

  // Enmienda.
  await page.getByRole("button", { name: "Crear enmienda" }).click();
  await page.getByLabel("Motivo de la enmienda (obligatorio)").fill("Prueba del recorrido");
  await page.locator(".modal-dialog button[type=submit]").click();
  await expect(page.locator(".banner-info", { hasText: "Versiones firmadas anteriores (1)" })).toBeVisible();
});

test("Residencia carga la ficha pero no puede firmar", async ({ page }) => {
  await login(page, "residente");
  // NEO-2026-000004: paciente de la cohorte ficticia con el ingreso incompleto.
  await page.goto("/pacientes/NEO-2026-000004/ingreso");
  await expect(page.locator("details.form-section").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Validar ingreso" })).toBeDisabled();
  await expect(
    page.locator(".banner-info", { hasText: "la firma del ingreso está reservada" }),
  ).toBeVisible();
});
