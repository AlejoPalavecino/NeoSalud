import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("en el teléfono el menú se abre como cajón y no hay desborde horizontal", async ({ page }) => {
  await login(page, "planta");
  const nav = page.getByRole("navigation", { name: "Secciones del sistema" });
  await expect(nav).not.toBeInViewport();
  await page.getByRole("button", { name: "Abrir menú" }).click();
  await expect(nav).toBeInViewport();
  await nav.getByRole("link", { name: "Estadísticas" }).click();
  await expect(page).toHaveURL(/\/estadisticas$/);
  await expect(nav).not.toBeInViewport();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});

test("tablero, recepciones y fotos entran en el teléfono", async ({ page }) => {
  await login(page, "jefatura");
  const overflow = () =>
    page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  for (const url of ["/tablero?mes=2026-11", "/configuracion", "/recepciones"]) {
    await page.goto(url);
    expect(await overflow(), url).toBe(false);
  }
  await page.getByRole("button", { name: "Pasar datos de una foto" }).click();
  await expect(page.getByRole("dialog").getByText("Tomar foto").first()).toBeVisible();
  expect(await overflow(), "ventana de fotos").toBe(false);
});
