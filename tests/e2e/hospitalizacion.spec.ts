import { expect, test } from "@playwright/test";
import { login } from "./helpers";

// «Hospitalización y epicrisis» (maqueta viewHE): lista con filtros y buscador, paciente elegido,
// resumen con una tarjeta por sistema y alertas que llevan a la pestaña.

test("lista de hospitalización, filtros, resumen y paso a una pestaña", async ({ page }) => {
  await login(page, "planta");
  await page.goto("/hospitalizacion");
  const list = page.getByRole("complementary", { name: "Pacientes" });
  const seg = list.getByRole("group", { name: "Filtrar pacientes" });
  await expect(seg.getByRole("button", { name: /Internados/ })).toHaveAttribute("aria-pressed", "true");
  const internados = Number(
    await seg
      .getByRole("button", { name: /Internados/ })
      .locator(".seg-count")
      .innerText(),
  );
  await expect(list.locator(".he-item")).toHaveCount(internados);
  // El primero queda elegido, con su resumen.
  await expect(list.locator(".he-item.is-on")).toHaveCount(1);
  // Once pestañas con preguntas: Metabólico se sumó en el corte 3 (D21).
  await expect(page.locator(".he-card")).toHaveCount(11);

  // Egresados: elegir uno muestra su resumen con la epicrisis pendiente.
  await seg.getByRole("button", { name: /Egresados/ }).click();
  const first = list.locator(".he-item").first();
  const name = await first.locator(".he-item-name").innerText();
  await first.click();
  await expect(page).toHaveURL(/p=NEO-/);
  await expect(page.locator(".he-title")).toHaveText(name);
  await expect(page.locator(".he-card", { hasText: "Epicrisis y egreso" })).not.toContainText("Al alta");
  // El filtro elegido se conserva al elegir.
  await expect(list.getByRole("button", { name: /Egresados/ })).toHaveAttribute("aria-pressed", "true");

  // Buscador.
  await list.getByLabel("Buscar paciente").fill(name.slice(0, 5));
  await expect(list.locator(".he-item").first()).toContainText(name.slice(0, 5));
  await list.getByLabel("Buscar paciente").fill("zzzz");
  await expect(list).toContainText("Ningún paciente coincide.");

  // Una tarjeta lleva a su pestaña.
  await page.locator(".he-card", { hasText: "Respiratorio" }).click();
  await expect(page.locator(".he-tab.is-on")).toContainText("Respiratorio");
  await expect(page.locator("[data-panel=resp]")).toBeVisible();
  await expect(page).toHaveURL(/tab=respiratorio/);
});

// docs/13 PED-31: la cabecera de Hospitalización tiene la EG corregida y los mismos diálogos de nivel
// de cuidados y aislamiento que la ficha de ingreso. Usa un paciente nacido hoy: los de la cohorte tienen
// fechas fijas y desde las 44 semanas corregidas el dato ya no se muestra.
test("cabecera de hospitalización: EG corregida, nivel de cuidados y aislamiento", async ({ page }) => {
  await login(page, "planta");
  await page.goto("/ingresos");
  const name = `RN Cabecera ${Date.now()}`;
  await page.getByLabel(/Nombre o «RN de …»/).fill(name);
  const birth = page.getByLabel("Fecha de nacimiento");
  await birth.fill((await birth.getAttribute("max"))!);
  await page.getByLabel("EG semanas").fill("33");
  await page.getByLabel("EG días").fill("4");
  await page.locator("#np-sector").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Crear y completar la ficha" }).click();
  await expect(page).toHaveURL(/\/ingreso$/);
  const code = page.url().match(/NEO-\d{4}-\d{6}/)![0];

  await page.goto(`/hospitalizacion?p=${code}`);
  const head = page.locator(".he-head");
  await expect(head).toContainText(name);
  await expect(head.locator(".he-facts")).toContainText("EG corregida 33+4");
  await head.getByRole("button", { name: "Cambiar nivel de cuidados" }).click();
  await expect(page.getByRole("dialog")).toContainText("Nuevo nivel de cuidados");
  await page.getByRole("button", { name: "Cancelar" }).click();
  await head.getByRole("button", { name: /aislamiento/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
