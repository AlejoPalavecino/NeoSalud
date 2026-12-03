import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { loadMaqueta } from "../contrast/maqueta";
import { login } from "./helpers";

// Recorridos de la etapa 2 (docs/02 recorrido 1, ingreso rápido, pase de sector, administración).
// Requiere la cohorte ficticia cargada (pnpm db:seed).

/* eslint-disable @typescript-eslint/no-explicit-any */
const maqueta = loadMaqueta();
const patients = maqueta.patients();
const isActive = (p: any) => p.status === "hospitalizado" || p.status === "ingreso_incompleto";

async function kpi(page: import("@playwright/test").Page, label: string) {
  const card = page.locator(".kpi", { has: page.locator(".kpi-label", { hasText: label }) });
  return Number(await card.locator(".kpi-value").innerText());
}

test("Inicio: los indicadores coinciden con la maqueta para la cohorte ficticia", async ({ page }) => {
  await login(page, "planta");
  await page.goto("/inicio");
  // La cohorte no cambia con la fecha: internados, ingresos sin firmar y altas pendientes.
  const created = await page.locator(".cuna:not(.cuna-free)").count();
  const active = patients.filter(isActive).length;
  expect(await kpi(page, "Internados")).toBeGreaterThanOrEqual(active);
  if ((await kpi(page, "Internados")) === active) {
    expect(created).toBe(active);
    expect(await kpi(page, "Ingresos sin firmar")).toBe(
      patients.filter(
        (p: any) => p.status === "ingreso_incompleto" || (isActive(p) && !p.admissionDraft.validated),
      ).length,
    );
  }
  expect(await kpi(page, "Altas pendientes")).toBe(
    patients.filter((p: any) => !isActive(p) && !p.epicrisisDraft.validated).length,
  );
  // Cada sector muestra «N de capacidad» según los sectores sembrados en la base
  // (prisma/demo-cohort.json, exportado de la maqueta): la maqueta puede ir adelante del producto.
  const seeded = JSON.parse(readFileSync("prisma/demo-cohort.json", "utf8")).sectors as {
    name: string;
    capacity: number;
  }[];
  for (const s of seeded)
    await expect(page.locator(".sector-title", { hasText: s.name })).toContainText(`de ${s.capacity}`);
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

test("pase de sector con historial", async ({ page }) => {
  await login(page, "planta");
  await page.goto("/ingresos?sector=UCIN");
  const name = `RN Pase E2E ${Date.now()}`;
  await page.getByLabel(/Nombre o «RN de …»/).fill(name);
  await page.getByRole("button", { name: "Crear y completar la ficha" }).click();
  await expect(page.locator(".history-facts")).toContainText("UCIN");
  await page.getByRole("button", { name: "Cambiar de sector" }).click();
  await page.getByLabel("Nuevo sector").selectOption("Intermedios");
  await page.getByLabel("Motivo (opcional)").fill("Mejoría");
  await page.getByRole("button", { name: "Confirmar pase" }).click();
  await expect(page.locator(".history-facts")).toContainText("Cuidados Intermedios");
  await page.getByRole("button", { name: "Cambiar de sector" }).click();
  await expect(page.getByRole("dialog")).toContainText("Mejoría");
});

test("Dirección consulta sin ingreso rápido ni pase de sector", async ({ page }) => {
  await login(page, "direccion");
  await page.goto("/inicio");
  await expect(page.getByRole("link", { name: "Ingreso rápido" })).toHaveCount(0);
  await expect(page.locator("a.cuna-free")).toHaveCount(0);
  await page.locator(".cuna:not(.cuna-free)").first().click();
  await expect(page.getByRole("button", { name: "Cambiar de sector" })).toHaveCount(0);
});

test("Administración: alta de usuario con contraseña temporal y bitácora", async ({ page }) => {
  await login(page, "jefatura");
  await page.goto("/administracion");
  await page.getByRole("button", { name: "Nuevo usuario" }).click();
  const username = `e2e${Date.now()}`;
  await page.getByLabel(/Nombre y apellido/).fill("Dra. Prueba E2E");
  await page.getByLabel(/Usuario para ingresar/).fill(username);
  await page.getByLabel(/^Rol/).selectOption("NURSING");
  await page.getByRole("button", { name: "Dar de alta" }).click();
  await expect(page.locator(".alert-warn")).toContainText(username);
  await expect(page.locator(".alert-warn .mono.text-lg")).toHaveText(/^\w{5}-\w{5}-\w{5}$/);
  await page.getByRole("tab", { name: "Auditoría" }).click();
  await expect(page.locator("table")).toContainText("Alta de usuario");
});
/* eslint-enable @typescript-eslint/no-explicit-any */
