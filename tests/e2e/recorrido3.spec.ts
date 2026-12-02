import { expect, test, type Locator } from "@playwright/test";
import { loadMaqueta, prepareLikeApp } from "../contrast/maqueta";
import { login } from "./helpers";

// Recorrido 3 de docs/02: prematuro extremo (24+2, 640 g) de la cohorte ficticia → cronología
// respiratoria con DBP Jensen y Bancalari iguales a la maqueta → agregar un cambio y ver los totales
// recalculados como en la maqueta → nutricional de 3 vías, catéteres, IAAS y ROP → cobertura.
// El paciente está egresado: sus totales no dependen de la fecha de hoy. Lo que se agrega se borra al final.

/* eslint-disable @typescript-eslint/no-explicit-any */
const m = loadMaqueta();
const p: any = m.patients().find((x: any) => Number(x.gaWeeks) === 24 && Number(x.birthWeight) === 640);
prepareLikeApp(m, p);
const ENG = m.engine;

const strip = (panel: Locator, label: string) =>
  panel
    .locator(".derived-item", {
      has: panel.page().locator(".derived-label", { hasText: new RegExp(`^${label}$`) }),
    })
    .locator(".derived-val");

test("recorrido 3: cronologías del prematuro extremo iguales a la maqueta", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, "planta");
  await page.goto("/hospitalizacion?f=egresados");
  const list = page.getByRole("complementary", { name: "Pacientes" });
  await list.getByLabel("Buscar paciente").fill(p.fullName);
  await list.locator(".he-item", { hasText: p.fullName }).click();
  await expect(page.locator(".he-title")).toHaveText(p.fullName);
  await expect(page.locator(".he-facts")).toContainText("24+2 semanas · 640 g");

  // Respiratoria: totales y DBP calculados como en la maqueta.
  await page.locator(".he-card", { hasText: "Respiratorio" }).click();
  const resp = page.locator("[data-panel=resp]");
  const r = ENG.deriveRespiratory(p);
  await expect(resp.locator("tbody tr")).toHaveCount(p.hosp.respEvents.length);
  await expect(strip(resp, "Oxígeno")).toHaveText(`${r.totals.o2} d`);
  await expect(strip(resp, "VMC")).toHaveText(`${r.totals.vmc} d`);
  await expect(strip(resp, "VAFO")).toHaveText(`${r.totals.vafo} d`);
  await expect(strip(resp, "O₂ al día 28")).toHaveText(r.o2Day28);
  await expect(strip(resp, "O₂ a las 36 sem")).toHaveText(r.o2At36w);
  await expect(strip(resp, "DBP Jensen \\(calculada\\)")).toHaveText(r.jensen);
  await expect(strip(resp, "DBP Bancalari \\(calculada\\)")).toHaveText(r.bancalari);

  // Agregar un cambio: aire ambiente desde el 10/11 → totales recalculados igual que la maqueta.
  const added = { date: "2026-11-10", event: "Destete", modality: "AA", precision: "Solo fecha" };
  const rec: any = { ...added, id: "nuevo" };
  m.timelines.TIMELINES.resp.normalize(rec, p);
  p.hosp.respEvents.push(rec);
  const r2 = ENG.deriveRespiratory(p);
  expect(r2.totals.o2).not.toBe(r.totals.o2);
  await resp.getByRole("button", { name: "Agregar cambio" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("#tlf-date").fill(added.date);
  await dialog.locator("#tlf-event").selectOption(added.event);
  await dialog.getByRole("radio", { name: "AA Aire ambiente" }).click();
  await dialog.getByRole("button", { name: "Guardar" }).click();
  await expect(resp.locator("tbody tr")).toHaveCount(p.hosp.respEvents.length);
  await expect(strip(resp, "Oxígeno")).toHaveText(`${r2.totals.o2} d`);
  await expect(strip(resp, "Soporte al egreso")).toHaveText("AA");
  await expect(strip(resp, "DBP Jensen \\(calculada\\)")).toHaveText(r2.jensen);

  // Cobertura: incompleta → la DBP queda pendiente como en la maqueta; se vuelve a completa.
  await resp.getByRole("button", { name: "Incompleta" }).click();
  await expect(resp.locator(".banner-warn")).toContainText("incompleta");
  p.hosp.respCoverage = "incompleta";
  await expect(strip(resp, "DBP Jensen \\(calculada\\)")).toHaveText(ENG.deriveRespiratory(p).jensen);
  await resp.getByRole("button", { name: "Completa al corte" }).click();
  await expect(resp.locator(".banner-warn")).toHaveCount(0);
  p.hosp.respCoverage = "completa";

  // Se borra el cambio agregado y los totales vuelven a los de la maqueta.
  await resp.locator("tbody tr", { hasText: "10/11/2026" }).getByRole("button", { name: "Editar" }).click();
  await dialog.getByRole("button", { name: "Eliminar" }).click();
  await dialog.getByRole("button", { name: "Confirmar eliminación" }).click();
  await expect(strip(resp, "Oxígeno")).toHaveText(`${r.totals.o2} d`);
  p.hosp.respEvents.pop();

  // Nutricional de 3 vías.
  await page.locator(".he-tab[data-tab=nutricion]").click();
  const nutr = page.locator("[data-panel=nutr]");
  const n = ENG.deriveNutrition(p);
  for (const via of ["Enteral", "Parenteral", "Suplementos"])
    await expect(nutr.locator("tbody td", { hasText: new RegExp(`^${via}$`) }).first()).toBeVisible();
  await expect(strip(nutr, "Días de parenteral")).toHaveText(`${n.nptDays} d`);
  await expect(strip(nutr, "100 cc/kg/día")).toHaveText(n.day100cc !== null ? `día ${n.day100cc}` : "Aún no");

  // Catéteres, IAAS y ROP.
  await page.locator(".he-tab[data-tab=accesos]").click();
  const cath = page.locator("[data-panel=cath]");
  await expect(strip(cath, "Días-catéter")).toHaveText(`${ENG.deriveCatheters(p).totalDays} d`);
  await page.locator(".he-tab[data-tab=infeccioso]").click();
  const iaas = page.locator("[data-panel=iaas]");
  await expect(strip(iaas, "Episodios")).toHaveText(String(p.hosp.iaasEpisodes.length));
  await page.locator(".he-tab[data-tab=prematurez]").click();
  const rop = page.locator("[data-panel=rop]");
  await expect(strip(rop, "Peor resultado")).toHaveText(ENG.deriveRopWorst(p).summary);
});
/* eslint-enable @typescript-eslint/no-explicit-any */
