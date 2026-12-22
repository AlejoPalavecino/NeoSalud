import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { loadMaqueta } from "../contrast/maqueta";
import { login, nativeSelect } from "./helpers";

// Recorridos de la etapa 2 (docs/02 recorrido 1, ingreso rápido, cambio de nivel de cuidados y
// aislamiento, administración).
// Requiere la cohorte ficticia cargada (pnpm db:seed).

/* eslint-disable @typescript-eslint/no-explicit-any */
const maqueta = loadMaqueta();
const patients = maqueta.patients();
const isActive = (p: any) => p.status === "hospitalizado" || p.status === "ingreso_incompleto";

async function kpi(page: import("@playwright/test").Page, label: string) {
  const card = page.locator(".kpi", { has: page.locator(".kpi-label", { hasText: label }) });
  return card.locator(".kpi-value").innerText();
}

test("Mi guardia: indicadores y pendientes coinciden con la maqueta para la cohorte ficticia", async ({
  page,
}) => {
  await login(page, "planta");
  await page.goto("/inicio");
  await expect(page.getByRole("heading", { name: "Mi guardia" })).toBeVisible();
  // La cohorte no cambia con la fecha: internados, ingresos sin firmar y epicrisis sin firmar.
  const created = await page.locator(".cuna:not(.cuna-free)").count();
  const active = patients.filter(isActive).length;
  const occupancy = (await kpi(page, "Ocupación")).match(/^(\d+) de 12$/);
  expect(occupancy).not.toBeNull();
  const internados = Number(occupancy![1]);
  expect(internados).toBeGreaterThanOrEqual(active);
  const items = page.locator(".guard-item");
  expect(Number(await kpi(page, "Para resolver"))).toBe(await items.count());
  if (internados === active) {
    expect(created).toBe(active);
    expect(await items.filter({ hasText: /Ingreso (incompleto, )?sin firmar/ }).count()).toBe(
      patients.filter(
        (p: any) => p.status === "ingreso_incompleto" || (isActive(p) && !p.admissionDraft.validated),
      ).length,
    );
  }
  expect(await items.filter({ hasText: "Epicrisis sin firmar" }).count()).toBe(
    patients.filter((p: any) => !isActive(p) && !p.epicrisisDraft.validated).length,
  );
  // Las cunas son del servicio (12): cada nivel dice cuántos internados tiene, sin tope por nivel, y las
  // cunas libres van aparte (prisma/demo-cohort.json, exportado de la maqueta).
  const seeded = JSON.parse(readFileSync("prisma/demo-cohort.json", "utf8")).levels as { name: string }[];
  for (const s of seeded)
    await expect(page.locator(".sector-title", { hasText: s.name })).toContainText(/\d+ internados?/);
  const free = Math.max(0, 12 - patients.filter(isActive).length);
  await expect(page.locator("#sec-libres")).toContainText(`${free} de 12`);
});

test("Inicio: el buscador atenúa las cunas que no coinciden", async ({ page }) => {
  await login(page, "planta");
  await page.goto("/inicio");
  const first = patients.find(isActive)!;
  await page.getByLabel("Buscar paciente").fill(first.fullName);
  await expect(page.locator(".cuna", { hasText: first.fullName }).first()).not.toHaveClass(/is-dimmed/);
  expect(await page.locator(".cuna.is-dimmed").count()).toBeGreaterThan(0);
});

test("ingreso rápido con solo el nombre, aparece en las fichas y abre el paciente", async ({ page }) => {
  await login(page, "guardia");
  await page.goto("/ingresos");
  const name = `RN de Prueba E2E ${Date.now()}`;
  await page.getByLabel(/Nombre o «RN de …»/).fill(name);
  await page.getByRole("button", { name: "Crear y seguir ingresando" }).click();
  await expect(page.locator(".alert[role=status]")).toContainText(name);
  const code = (await page.locator(".alert[role=status] .mono").innerText()).trim();
  expect(code).toMatch(/^NEO-\d{4}-\d{6}$/);
  await expect(page.getByLabel(/Nombre o «RN de …»/)).toHaveValue("");
  const row = page.locator(".he-item", { hasText: name });
  await expect(row).toContainText("Ingreso incompleto");
  await row.click();
  await expect(page).toHaveURL(new RegExp(`/pacientes/${code}/ingreso$`));
  await expect(page.locator(".history-name")).toHaveText(name);
  await expect(page.locator(".history-facts")).toContainText("EG sin responder");
});

test("cambio de nivel de cuidados con motivo obligatorio, recorrido y aislamiento", async ({ page }) => {
  await login(page, "planta");
  await page.goto("/ingresos?sector=UCI");
  const name = `RN Nivel E2E ${Date.now()}`;
  await page.getByLabel(/Nombre o «RN de …»/).fill(name);
  await page.getByRole("button", { name: "Crear y completar la ficha" }).click();
  await expect(page.locator(".history-facts")).toContainText("UCI");

  await page.getByRole("button", { name: "Cambiar nivel de cuidados" }).click();
  const dialog = page.getByRole("dialog");
  await nativeSelect(dialog, "Nuevo nivel de cuidados").selectOption("UTI2");
  // Sin motivo el navegador no deja enviar: el cambio no se registra.
  await dialog.getByRole("button", { name: "Registrar cambio" }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByLabel(/Motivo/).fill("Sin soporte respiratorio hace 48 h");
  await dialog.getByRole("button", { name: "Registrar cambio" }).click();
  await expect(page.locator(".history-facts")).toContainText("UTI 2");
  await page.getByRole("button", { name: "Cambiar nivel de cuidados" }).click();
  await expect(page.getByRole("dialog").locator(".level-descenso")).toContainText("Sin soporte respiratorio");
  await page.getByRole("button", { name: "Cancelar" }).click();

  await page.getByRole("button", { name: "Indicar aislamiento" }).click();
  // Sin precauciones no se guarda; se pueden combinar.
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("al menos una precaución");
  await page.getByRole("dialog").getByLabel("Contacto").check();
  await page
    .getByRole("dialog")
    .getByRole("checkbox", { name: /^Protector/ })
    .check();
  await page.getByRole("dialog").getByLabel("Motivo o germen").fill("Hisopado positivo para KPC");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.locator(".history-id .iso-badge")).toHaveText("Aislamiento: contacto + protector");
  await expect(page.locator(".history-facts")).toContainText("UTI 2");

  await page.goto("/inicio");
  await expect(page.locator(".cuna", { hasText: name }).locator(".cuna-iso")).toHaveText(
    "Aislamiento: contacto + protector",
  );
  await expect(
    page
      .locator("section.sector", { has: page.locator(".cuna", { hasText: name }) })
      .locator(".sector-title"),
  ).toContainText("UTI 2");
});

test("Dirección consulta sin ingreso rápido, cambio de nivel ni aislamiento", async ({ page }) => {
  await login(page, "direccion");
  await page.goto("/inicio");
  await expect(page.getByRole("link", { name: "Ingreso rápido" })).toHaveCount(0);
  await expect(page.locator("a.cuna-free")).toHaveCount(0);
  await page.locator(".cuna:not(.cuna-free)").first().click();
  await expect(page.locator(".history-name")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cambiar nivel de cuidados" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /aislamiento/ })).toHaveCount(0);
});

test("Administración: alta de usuario con contraseña temporal y bitácora", async ({ page }) => {
  await login(page, "jefatura");
  await page.goto("/administracion");
  await page.getByRole("button", { name: "Nuevo usuario" }).click();
  const username = `e2e${Date.now()}`;
  await page.getByLabel(/Nombre y apellido/).fill("Dra. Prueba E2E");
  await page.getByLabel(/Usuario para ingresar/).fill(username);
  await nativeSelect(page, /^Rol/).selectOption("NURSING");
  await page.getByRole("button", { name: "Dar de alta" }).click();
  await expect(page.locator(".alert-warn[role=status]")).toContainText(username);
  await expect(page.locator(".alert-warn[role=status] .mono.text-lg")).toHaveText(/^\w{5}-\w{5}-\w{5}$/);
  await page.getByRole("tab", { name: "Auditoría" }).click();
  await expect(page.locator("table")).toContainText("Alta de usuario");
});
/* eslint-enable @typescript-eslint/no-explicit-any */
