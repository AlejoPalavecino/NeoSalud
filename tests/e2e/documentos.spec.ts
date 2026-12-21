import { expect, test } from "@playwright/test";
import { login } from "./helpers";

// Corte 4 de docs/12: plantilla de indicaciones al alta (PED-18), resumen de internación sin alta en
// PDF o Word (PED-19) e ingreso en Word (PED-20). Cada descarga queda en la auditoría y el resumen no
// cambia el estado del paciente.

test("internado: plantilla al alta, resumen sin alta en Word e ingreso en Word, auditados", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  await login(page, "planta");
  await page.goto("/ingresos");
  const name = `RN Resumen ${Date.now()}`;
  await page.getByLabel(/Nombre o «RN de …»/).fill(name);
  const birth = new Date(Date.now() - 5 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel("Fecha de nacimiento").fill(birth);
  // Ingreso el día del nacimiento: deja elegir un corte anterior a hoy (docs/13 PED-32).
  await page.getByLabel("Fecha de ingreso a la unidad").fill(birth);
  await page.getByLabel("EG semanas").fill("36");
  await page.getByLabel("Peso al nacer (g)").fill("2500");
  await page.locator("#np-sector").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Crear y completar la ficha" }).click();
  await expect(page).toHaveURL(/\/ingreso$/);
  const base = page.url().replace(/\/ingreso$/, "");
  const code = decodeURIComponent(base.split("/").at(-1)!);

  // PED-20: el borrador del ingreso se descarga en Word con «borrador» en el nombre.
  await page
    .getByRole("button", { name: /Generar/ })
    .first()
    .click();
  const word = page.getByRole("link", { name: "Descargar Word" });
  await expect(word).toBeVisible();
  const docx = await page.request.get((await word.getAttribute("href"))!);
  expect(docx.status()).toBe(200);
  expect(docx.headers()["content-type"]).toContain("wordprocessingml");
  expect(docx.headers()["content-disposition"]).toContain("-borrador.docx");
  expect([...(await docx.body()).subarray(0, 2)]).toEqual([0x50, 0x4b]);

  // PED-21 provisoria (D23): la hoja de indicaciones sale de la sección 6 del borrador.
  const sheetHref = await page
    .getByRole("link", { name: "Hoja de indicaciones (Word)" })
    .getAttribute("href");
  const sheet = await page.request.get(sheetHref!);
  expect(sheet.status()).toBe(200);
  expect(sheet.headers()["content-disposition"]).toContain("-indicaciones-borrador.docx");
  const sheetHtml = await page.request.get(sheetHref!.replace("formato=docx", "formato=html"));
  expect(await sheetHtml.text()).toContain("Tomado del borrador del ingreso, sin validar.");

  await page.goto(`${base}/egreso`);

  // PED-18: la plantilla llena las indicaciones; con texto pide confirmar antes de reemplazar.
  const bar = page.locator("[data-panel=discharge-tpl]");
  await expect(bar).toContainText("Indicaciones al alta");
  await bar.getByRole("button", { name: "Usar plantilla" }).click();
  const ind = page.locator("#fx-indications");
  await expect(ind).toHaveValue(/Control pediátrico/);
  await ind.fill("Texto propio");
  await expect(page.locator("[data-section=d-indicaciones] .status-pill[role=status]")).toHaveText(
    "Guardado",
  );
  await bar.getByRole("button", { name: "Usar plantilla" }).click();
  await expect(bar).toContainText("La plantilla lo reemplaza por completo");
  await bar.getByRole("button", { name: "Cancelar" }).click();
  await expect(ind).toHaveValue("Texto propio");
  await bar.getByRole("button", { name: "Usar plantilla" }).click();
  await bar.getByRole("button", { name: "Reemplazar" }).click();
  await expect(ind).toHaveValue(/Control pediátrico/);

  // PED-19: el resumen al corte de hoy, vista previa y descarga en Word.
  const summary = page.getByRole("region", { name: "Resumen de internación" });
  await summary.getByText("Vista previa").click();
  await expect(summary.locator(".summary-preview")).toContainText(
    "Este resumen no constituye epicrisis ni alta.",
  );
  const href = await summary.getByRole("link", { name: "Descargar resumen (Word)" }).getAttribute("href");
  const res = await page.request.get(href!);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-disposition"]).toMatch(/resumen-internacion-\d{4}-\d{2}-\d{2}\.docx/);
  // docs/13 PED-32: se puede elegir otro día; la vista previa y la descarga usan ese corte.
  const yesterday = new Date(Date.now() - 86_400_000).toLocaleDateString("sv-SE", {
    timeZone: "America/Argentina/Buenos_Aires",
  });
  await summary.getByLabel("Fecha de corte").fill(yesterday);
  await summary.getByText("Vista previa").click();
  const [y, m, d] = yesterday.split("-");
  await expect(summary.locator(".summary-preview")).toContainText(`Paciente internado al ${d}/${m}/${y}`);
  await expect(summary.getByRole("link", { name: "Descargar resumen (Word)" })).toHaveAttribute(
    "href",
    new RegExp(`corte=${yesterday}`),
  );
  // Una fecha de corte anterior al ingreso se rechaza en el servidor.
  const bad = await page.request.get(href!.replace(/corte=[\d-]+/, "corte=2000-01-01"));
  expect(bad.status()).toBe(400);

  // El paciente sigue internado y sin epicrisis.
  await page.reload();
  await expect(page.getByRole("button", { name: "Generar epicrisis" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Resumen de internación" })).toBeVisible();

  // Auditoría (la ve Administración TI): plantilla, resumen y Word del ingreso, con el código del paciente.
  const admin = await (await browser.newContext()).newPage();
  await login(admin, "admin");
  await admin.goto(`/administracion?tab=auditoria&registro=${encodeURIComponent(code)}`);
  for (const label of [
    "Plantilla de indicaciones al alta aplicada",
    "Resumen de internación (sin alta)",
    "Descarga en Word",
    "Hoja de indicaciones (provisoria)",
  ])
    await expect(admin.getByText(label).first()).toBeVisible();
  await admin.context().close();
});
