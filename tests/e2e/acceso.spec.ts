import { expect, test } from "@playwright/test";
import { login, navLabels } from "./helpers";

test("sin sesión, cualquier sección lleva a ingresar", async ({ page }) => {
  for (const path of ["/inicio", "/estadisticas", "/administracion", "/cuenta"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/ingresar$/);
  }
});

test("contraseña incorrecta muestra un error genérico", async ({ page }) => {
  await page.goto("/ingresar");
  await page.getByLabel("Usuario").fill("planta");
  await page.getByLabel("Contraseña").fill("incorrecta");
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.locator(".alert[role=alert]")).toHaveText("Usuario o contraseña incorrectos.");
});

// Menú esperado por rol (docs/01 §4, maqueta/app.js renderNav).
const MENUS: Record<string, string[]> = {
  jefatura: [
    "Inicio",
    "Recepciones",
    "Ingreso",
    "Hospitalización y epicrisis",
    "Importar datos",
    "Tablero",
    "Estadísticas",
    "Exportar",
    "Configuración",
    "Administración",
  ],
  planta: [
    "Inicio",
    "Recepciones",
    "Ingreso",
    "Hospitalización y epicrisis",
    "Importar datos",
    "Tablero",
    "Estadísticas",
    "Exportar",
    "Configuración",
  ],
  guardia: [
    "Inicio",
    "Recepciones",
    "Ingreso",
    "Hospitalización y epicrisis",
    "Importar datos",
    "Tablero",
    "Estadísticas",
    "Configuración",
  ],
  residente: [
    "Inicio",
    "Recepciones",
    "Ingreso",
    "Hospitalización y epicrisis",
    "Tablero",
    "Estadísticas",
    "Configuración",
  ],
  enfermeria: [
    "Inicio",
    "Recepciones",
    "Ingreso",
    "Hospitalización y epicrisis",
    "Importar datos",
    "Tablero",
    "Estadísticas",
    "Configuración",
  ],
  direccion: [
    "Inicio",
    "Recepciones",
    "Ingreso",
    "Hospitalización y epicrisis",
    "Tablero",
    "Estadísticas",
    "Exportar",
    "Configuración",
  ],
  admin: ["Administración"],
};

for (const [user, menu] of Object.entries(MENUS)) {
  test(`menú de ${user}`, async ({ page }) => {
    await login(page, user);
    expect(await navLabels(page)).toEqual(menu);
  });
}

test("una sección sin permiso no existe para ese rol", async ({ page }) => {
  await login(page, "direccion");
  const r = await page.goto("/importar");
  expect(r?.status()).toBe(404);
  const r2 = await page.goto("/administracion");
  expect(r2?.status()).toBe(404);
});

test("administración TI entra directo a Administración, sin datos clínicos", async ({ page }) => {
  await login(page, "admin");
  await expect(page).toHaveURL(/\/administracion$/);
  expect((await page.goto("/estadisticas"))?.status()).toBe(404);
});

test("Mi cuenta muestra la sesión actual y salir cierra la sesión", async ({ page }) => {
  await login(page, "planta");
  await page.locator("summary.role-trigger").click();
  await page.getByRole("link", { name: "Mi cuenta y sesiones" }).click();
  await expect(page.getByRole("heading", { name: "Mi cuenta" })).toBeVisible();
  await expect(page.getByText("Esta sesión")).toBeVisible();
  await page.locator("summary.role-trigger").click();
  await page.getByRole("button", { name: "Salir" }).click();
  await expect(page).toHaveURL(/\/ingresar$/);
  await page.goto("/inicio");
  await expect(page).toHaveURL(/\/ingresar$/);
});

test("fuera de producción el entorno se identifica como datos ficticios", async ({ page }) => {
  await login(page, "planta");
  await expect(page.locator(".env-pill")).toContainText("Datos ficticios");
});
