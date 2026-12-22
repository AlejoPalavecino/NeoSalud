import { expect, test } from "@playwright/test";
import { login, nativeSelect } from "./helpers";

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

// docs/13, corte 3 (PED-26 a PED-30): ramas de la clínica neurológica, EEG en la cronología, dilatación
// ventricular solo con una imagen, y las frases fijas en el resumen de internación.
test("neurología: tratamiento, EEG, dilatación ventricular y párrafo del resumen", async ({ page }) => {
  await login(page, "planta");
  await page.goto("/ingresos");
  await page.getByLabel(/Nombre o «RN de …»/).fill(`RN Neurología ${Date.now()}`);
  const birth = page.getByLabel("Fecha de nacimiento");
  const today = (await birth.getAttribute("max"))!;
  await birth.fill(today);
  await page.getByLabel("EG semanas").fill("39");
  await page.locator("#np-sector").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Crear y completar la ficha" }).click();
  await expect(page).toHaveURL(/\/ingreso$/);
  const code = page.url().match(/NEO-\d{4}-\d{6}/)![0];
  await page.goto(`/hospitalizacion?p=${code}&tab=neuro`);

  const clinic = page.locator("[data-section=h-neuro]");
  const yes = (scope: typeof clinic, label: string) =>
    scope.getByRole("group", { name: label }).getByRole("button", { name: "Sí", exact: true }).click();
  await yes(clinic, "Convulsiones");
  await nativeSelect(clinic, /Anticonvulsivante 1/).selectOption("Fenobarbital");
  await expect(nativeSelect(clinic, /Anticonvulsivante 2/)).toHaveCount(1);
  // El que queda no figura entre los usados: avisa, no lo corrige.
  await clinic.getByRole("checkbox", { name: "Lidocaína" }).check();
  await expect(clinic.locator(".banner-warn")).toContainText("Queda con lidocaína");
  await clinic.getByRole("checkbox", { name: "Ninguno" }).check();
  await expect(clinic.getByRole("checkbox", { name: "Lidocaína" })).not.toBeChecked();
  await expect(clinic.locator(".banner-warn")).toHaveCount(0);
  await yes(clinic, "Hipotermia terapéutica");
  await nativeSelect(clinic, /Duración de la hipotermia/).selectOption({ index: 1 });
  await nativeSelect(clinic, /Recalentamiento/).selectOption("Sin complicaciones");

  // Un EEG no abre la pregunta de la dilatación; una ecografía sí.
  const panel = page.locator("[data-panel=neuroimg]");
  const addStudy = async (type: string, result: string, value: string) => {
    await panel.getByRole("button", { name: "Agregar estudio" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/^Fecha/).fill(today);
    await nativeSelect(dialog, /Tipo de estudio/).selectOption(type);
    await nativeSelect(dialog, result).selectOption(value);
    await dialog.getByRole("button", { name: /Guardar|Agregar/ }).click();
    await expect(dialog).toHaveCount(0);
    await expect(panel).toContainText(value);
  };
  const dilatation = page.locator("[data-section=h-neuroimg]");
  await addStudy("EEGa", "Resultado", "Con crisis eléctricas");
  await expect(dilatation).toHaveCount(0);
  await addStudy("Ecografía cerebral", "Hallazgo", "HIV grado III");
  await yes(dilatation, "Dilatación ventricular posthemorrágica");
  await yes(dilatation, "Punciones evacuadoras");
  await dilatation.getByLabel("Cantidad de punciones evacuadoras").fill("2");
  await dilatation.getByRole("checkbox", { name: "Reservorio" }).check();
  await dilatation.getByRole("checkbox", { name: "Derivación ventrículo-subgaleal" }).check();

  // Se guardó en el servidor: al recargar sigue todo y el resumen usa las frases fijas.
  await expect(async () => {
    await page.reload();
    await expect(dilatation.getByRole("checkbox", { name: "Derivación ventrículo-subgaleal" })).toBeChecked({
      timeout: 2_000,
    });
  }).toPass();
  await page.goto(`/pacientes/${code}/egreso`);
  const text = page
    .locator("textarea, .doc-text, pre")
    .filter({ hasText: "8. EVOLUCIÓN NEUROLÓGICA" })
    .first();
  await page
    .getByRole("button", { name: /Generar/ })
    .first()
    .click();
  for (const phrase of [
    "Recibe hipotermia terapéutica durante 72 h según protocolo, con recalentamiento sin complicaciones.",
    "): con crisis eléctricas.",
    "Convulsiones tratadas con fenobarbital; queda sin anticonvulsivantes.",
    "Dilatación ventricular posthemorrágica: Sí (punciones evacuadoras: 2; tratamiento: reservorio y derivación ventrículo-subgaleal).",
  ])
    await expect(text).toContainText(phrase);
});
