import { expect, test, type Page } from "@playwright/test";
import { generate } from "otplib";
import { DEMO_PASSWORD, DEMO_TOTP_SECRET } from "../../prisma/demo-users";
import { loadMaqueta, prepareLikeApp } from "../contrast/maqueta";
import { epicrisisWithOldNames } from "../contrast/pending-epicrisis";
import { login } from "./helpers";

// Recorrido 4 de docs/02: epicrisis sin redactar de cero. Prematuro extremo de la cohorte ficticia
// (24+2, 640 g, egresado con la epicrisis firmada) → enmienda → regenerar con el mismo texto que la
// maqueta → edición a mano → vista de impresión → nueva firma. Y un egreso completo de un internado:
// faltantes → fecha y condición → generar → completar → firmar → Egresado, cuna libre → enmienda.

/* eslint-disable @typescript-eslint/no-explicit-any */
const m = loadMaqueta();
const p: any = m.patients().find((x: any) => Number(x.gaWeeks) === 24 && Number(x.birthWeight) === 640);
prepareLikeApp(m, p);
// La cohorte de la base pasó los valores heredados de la maqueta a las opciones actuales del esquema
// (scripts/export-demo-cohort.ts, SECTION_VALUE_MAP): se aplica lo mismo antes de comparar.
const LEGACY: [any, string, Record<string, string>][] = [
  [p.discharge, "screenOximetry", { Negativa: "Normal" }],
  [p.discharge, "screenRedReflex", { Presente: "Normal", "Presente (post láser)": "Normal" }],
  [p.hosp.cardio, "dapInvasive", { Quirúrgico: "Ligadura quirúrgica" }],
  // TET = tubo endotraqueal.
  [p.hosp, "surfactantRoute", { TET: "Por tubo en ventilación mecánica" }],
];
for (const [obj, key, map] of LEGACY) if (obj && Object.hasOwn(map, obj[key])) obj[key] = map[obj[key]];
// El texto firmado de la cohorte tiene los espacios completados con esta leyenda (prisma/seed-cohort.ts);
// al regenerar se conservan.
const SEEDED = "[completado en la demostración]";
const NOTE = "Nota agregada a mano en el recorrido 4";
// Líneas del texto, sin las notas a mano (regenerar las conserva: pueden venir de otra corrida).
const lines = (t: string) =>
  t
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l) => l && !l.startsWith(NOTE));

async function sign(page: Page) {
  await page.getByRole("button", { name: "Validar epicrisis" }).click();
  await page.getByLabel("Contraseña").fill(DEMO_PASSWORD);
  await page.getByLabel("Código del teléfono").fill(await generate({ secret: DEMO_TOTP_SECRET }));
  await page.getByRole("button", { name: "Firmar", exact: true }).click();
  await expect(page.locator(".banner-ok", { hasText: "Epicrisis validada por" })).toBeVisible();
}

async function amend(page: Page) {
  await page.getByRole("button", { name: "Crear enmienda" }).click();
  await page.getByLabel("Motivo de la enmienda (obligatorio)").fill("Prueba del recorrido 4");
  await page.locator(".modal-dialog button[type=submit]").click();
  await expect(page.locator(".banner-info", { hasText: "Enmienda en curso" })).toBeVisible();
}

test("recorrido 4: epicrisis del prematuro extremo igual a la maqueta, editada y firmada", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await login(page, "planta");
  await page.goto(`/pacientes/${p.id}/egreso`);
  await expect(page.locator(".history-id .status-pill")).toHaveText("Egresado");
  const draft = page.locator(".draft-textarea");
  await expect(page.locator(".draft-sheet-head")).toContainText(`Epicrisis neonatal · ${p.fullName}`);

  // Enmienda (si una corrida anterior quedó a mitad, la enmienda ya está abierta) y regeneración: el
  // motor arma el mismo texto que la maqueta.
  if (await page.getByRole("button", { name: "Crear enmienda" }).isVisible()) {
    await expect(draft).toHaveAttribute("readonly", "");
    await amend(page);
  }
  await page.getByRole("button", { name: "Regenerar epicrisis" }).click();
  await expect(page.locator(".banner-ok", { hasText: "Epicrisis regenerada" })).toBeVisible();
  // Punto 3 (PED-17): si el ingreso de este paciente está firmado en la base (depende de lo que hayan
  // hecho otros recorridos con él), el producto copia ese ingreso; la maqueta recibe el mismo texto.
  const got = await draft.inputValue();
  const head = got.split("3. MOTIVO DE INGRESO Y EVOLUCIÓN INICIAL\n")[1]?.split("\n")[0] ?? "";
  const signed = /^Tomado del ingreso firmado el (\d{2})\/(\d{2})\/(\d{4}) (\d{2}:\d{2}) por (.+)\.$/.exec(
    head,
  );
  let base: any = p;
  if (signed) {
    const adm = await page.context().newPage();
    await adm.goto(`/pacientes/${p.id}/ingreso`);
    const admText = await adm.locator(".draft-textarea").inputValue();
    await adm.close();
    const [, d, mo, y, hm, by] = signed;
    base = {
      ...p,
      admissionDraft: {
        validated: true,
        text: admText,
        validatedBy: by,
        validatedAt: `${y}-${mo}-${d} ${hm}`,
      },
    };
  }
  // «complete»: el producto todavía no tiene la epicrisis concisa (docs/16 PED-57).
  const expected = epicrisisWithOldNames(
    String(m.engine.generateEpicrisisDraft(base, { complete: true })),
  ).replaceAll("_____", SEEDED);
  expect(lines(got)).toEqual(lines(expected));

  // Edición a mano: se guarda sola.
  const note = `${NOTE} (${Date.now()}).`;
  await draft.fill(`${await draft.inputValue()}\n${note}`);
  await expect(page.locator(".draft-sheet-head")).toContainText("Guardado");

  // Vista de impresión.
  const href = await page.getByRole("link", { name: "Vista impresión (PDF)" }).getAttribute("href");
  const pdf = await page.request.get(href!);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");

  // Nueva firma: sigue egresado y la versión anterior queda en el historial.
  await sign(page);
  expect(await draft.inputValue()).toContain(note);
  await expect(page.locator(".history-id .status-pill")).toHaveText("Egresado");
  await expect(page.locator(".banner-info", { hasText: "Versiones firmadas anteriores" })).toBeVisible();
});

test("egreso completo de un internado: faltantes, firma, Egresado, cuna libre y enmienda", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await login(page, "planta");
  await page.goto("/ingresos");
  const name = `RN Egreso ${Date.now()}`;
  await page.getByLabel(/Nombre o «RN de …»/).fill(name);
  const birth = new Date(Date.now() - 10 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel("Fecha de nacimiento").fill(birth);
  await page.getByLabel("EG semanas").fill("38");
  await page.getByLabel("Peso al nacer (g)").fill("3100");
  const sector = page.locator("#np-sector");
  await sector.selectOption({ index: 1 });
  await page.getByRole("button", { name: "Crear y completar la ficha" }).click();
  await expect(page).toHaveURL(/\/ingreso$/);
  const egreso = page.url().replace(/\/ingreso$/, "/egreso");
  await page.goto(egreso);

  // Internado: nada generado, falta fecha y condición.
  const check = page.locator(".epi-check");
  await expect(check).toContainText("Para poder firmar falta: fecha de egreso · condición al egreso.");
  await expect(page.getByRole("button", { name: "Validar epicrisis" })).toBeDisabled();

  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
  await page.locator("#fx-date").fill(today);
  await page.locator("#fx-condition").selectOption("Alta a domicilio");
  await expect(page.locator("[data-section=d-egreso] .status-pill[role=status]")).toHaveText("Guardado");
  // La rama del vivo aparece con la condición.
  await expect(page.locator("#fx-weightG")).toBeVisible();

  await page.getByRole("button", { name: "Generar epicrisis" }).click();
  const draft = page.locator(".draft-textarea");
  await expect(draft).toHaveValue(/EPICRISIS NEONATAL · UNIDAD DE NEONATOLOGÍA/);
  if ((await draft.inputValue()).includes("_____")) {
    await expect(check).toContainText("completar los espacios _____ del texto");
    await draft.fill((await draft.inputValue()).replaceAll("_____", "sin hallazgos (prueba)"));
    await expect(page.locator(".draft-sheet-head")).toContainText("Guardado");
  }
  await expect(check).toHaveCount(0);

  await sign(page);
  await expect(page.locator(".history-id .status-pill")).toHaveText("Egresado");
  await expect(draft).toHaveAttribute("readonly", "");

  // La cuna quedó libre.
  await page.goto("/inicio");
  await expect(page.locator(".cuna").first()).toBeVisible();
  await expect(page.locator(".cuna", { hasText: name })).toHaveCount(0);

  // Enmienda: el documento firmado se conserva y el paciente sigue egresado.
  await page.goto(egreso);
  await amend(page);
  await expect(page.locator(".banner-info", { hasText: "Versiones firmadas anteriores (1)" })).toBeVisible();
  await expect(page.locator(".history-id .status-pill")).toHaveText("Egresado");
  // Se vuelve a firmar: no queda un alta pendiente que cambie los indicadores de Inicio.
  await sign(page);
});
/* eslint-enable @typescript-eslint/no-explicit-any */
