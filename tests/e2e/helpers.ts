import { expect, type Locator, type Page } from "@playwright/test";
import { generate } from "otplib";
import { DEMO_PASSWORD, DEMO_TOTP_SECRET } from "../../prisma/demo-users";

export async function login(page: Page, username: string) {
  await page.goto("/ingresar");
  await page.getByLabel("Usuario").fill(username);
  await page.getByLabel("Contraseña").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page).toHaveURL(/\/ingresar\/codigo/);
  await page.getByLabel("Código de 6 números").fill(await generate({ secret: DEMO_TOTP_SECRET }));
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/ingresar"));
}

export async function navLabels(page: Page) {
  return page.getByRole("navigation", { name: "Secciones del sistema" }).getByRole("link").allInnerTexts();
}

/** El <select> nativo detrás del desplegable propio (components/ui/select.tsx), buscado por su rótulo:
 *  el botón visible también lleva ese rótulo, así que getByLabel solo encontraría dos elementos. */
export function nativeSelect(scope: Page | Locator, label: string | RegExp) {
  return scope.locator("select").and(scope.getByLabel(label));
}
