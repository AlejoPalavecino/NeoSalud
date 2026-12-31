import { randomBytes } from "node:crypto";
import { deflateSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import { login, nativeSelect } from "./helpers";

// Tablero, camas por fecha, estado a los 28 días y fotos de la planilla (docs/17 PED-64 a PED-66), sobre la
// cohorte ficticia. Los números contra la maqueta se comprueban en tests/integration/cohort.test.ts.

test("tablero: tarjetas, filtros en la URL y camas con su fecha", async ({ page }) => {
  await login(page, "jefatura");
  await page.goto("/tablero?mes=2026-11");
  const cards = page.locator(".db-card");
  await expect(cards).toHaveCount(12);
  await expect(page.locator(".panel-title")).toContainText([
    "Nacidos vivos, mes a mes",
    "Nacimientos y recepción",
    "Flujo de pacientes",
    "Cuidados y soporte",
    "Morbilidad",
    "Demanda y perfil neonatal",
    "Capacidad y saturación",
    "Resultados y mortalidad",
  ]);

  await cards.filter({ hasText: "Ocupación global" }).click();
  await expect(page).toHaveURL(/ver=O05/);
  await expect(page.locator(".panel-title").first()).toHaveText("Ocupación global, mes a mes");

  // Con un filtro de bebés la ocupación no corresponde: es de todo el servicio.
  await nativeSelect(page, "Edad gestacional").selectOption("<32", { force: true });
  await expect(page).toHaveURL(/eg=%3C32/);
  await expect(cards.filter({ hasText: "Ocupación global" })).toContainText("—");
  await page.getByRole("link", { name: "Quitar filtros" }).click();
  await expect(page).not.toHaveURL(/eg=/);

  // 12 camas en octubre (372 días-cama); desde el 17/10 con 10 camas son 342.
  const beds = cards.filter({ hasText: "Ocupación global" });
  await page.goto("/tablero?mes=2026-10");
  await expect(beds).toContainText("de 372 días-cama");
  await page.goto("/configuracion");
  await page.getByLabel("Camas operativas").fill("10");
  await page.getByLabel("Vigentes desde").fill("2026-10-17");
  await page.getByRole("button", { name: "Guardar camas" }).click();
  await expect(page.locator(".beds-list")).toContainText("10 camas desde el 17/10/2026");
  await page.goto("/tablero?mes=2026-10");
  await expect(beds).toContainText("de 342 días-cama");
  await page.goto("/configuracion");
  await page.getByRole("button", { name: "Quitar el cambio del 17/10/2026" }).click();
  await expect(page.locator(".beds-list")).toHaveText("12 camas en todo el período");
});

test("recepciones: período, estado a los 28 días y dos fotos que no salen del navegador", async ({
  page,
}) => {
  await login(page, "guardia");
  await page.goto("/recepciones?periodo=all");
  const rows = page.locator(".rec-table tbody tr");

  // El estado a los 28 días: «Fallecido» exige la fecha; después se deja como estaba.
  const row = rows.filter({ has: page.getByRole("button", { name: /28 días: Sin responder/ }) }).first();
  const mother = await row.locator("td").nth(1).innerText();
  await row.getByRole("button", { name: /28 días/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(mother);
  await nativeSelect(dialog, "¿Cómo está?").selectOption("Fallecido", { force: true });
  await dialog.getByRole("button", { name: "Guardar" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Cargá la fecha del fallecimiento");
  await nativeSelect(dialog, "¿Cómo está?").selectOption("Vivo", { force: true });
  await dialog.getByRole("button", { name: "Guardar" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText("Estado a los 28 días");

  // Dos fotos y dos renglones de la misma hoja del libro.
  let bytes = 0;
  page.on("request", (r) => {
    if (r.method() === "POST") bytes = Math.max(bytes, r.postDataBuffer()?.length ?? 0);
  });
  await page.getByRole("button", { name: "Pasar datos de una foto" }).click();
  await expect(dialog).toContainText("no se guardan ni se envían");
  const photo = { name: "hoja.png", mimeType: "image/png", buffer: png(400, 300) };
  await dialog.getByLabel("Elegir imagen de la hoja 1").setInputFiles(photo);
  await dialog.getByLabel("Elegir imagen de la hoja 2").setInputFiles(photo);
  await expect(dialog.getByRole("img", { name: /Foto de la hoja/ })).toHaveCount(2);
  await dialog.getByRole("button", { name: "Guardar recepción" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Las fotos no cargan los datos");

  const stamp = Date.now().toString().slice(-6);
  for (const [i, button] of ["Guardar y pasar otro renglón", "Guardar recepción"].entries()) {
    await dialog
      .locator("#fx-motherName, [id$=motherName]")
      .first()
      .fill(`Renglón ${i + 1} ${stamp}`);
    await nativeSelect(dialog, /Destino/).selectOption("Internación conjunta", { force: true });
    if (!i) {
      await dialog.getByRole("button", { name: button }).click();
      await expect(dialog.getByRole("alert")).toContainText("Elegí de dónde son las fotos");
      await nativeSelect(dialog, /De dónde son las fotos/).selectOption("Libro de partos", { force: true });
    }
    await dialog.getByRole("button", { name: button }).click();
    await expect(page.getByRole("status")).toContainText(/REC-\d{4}-\d{4} guardada/);
    if (!i) {
      // Sigue abierto, con las fotos y sin los datos del bebé anterior.
      await expect(dialog.getByRole("img", { name: /Foto de la hoja/ })).toHaveCount(2);
      await expect(dialog.locator("[id$=motherName]").first()).toHaveValue("");
    }
  }
  await expect(dialog).toHaveCount(0);
  await expect(rows.filter({ hasText: stamp })).toHaveCount(2);
  await expect(rows.filter({ hasText: stamp }).first()).toContainText("Foto: libro de partos, dos hojas");
  expect(bytes).toBeGreaterThan(0);
  expect(bytes).toBeLessThan(photo.buffer.length);
});

/** PNG gris con ruido: pesa más que cualquier envío del formulario. */
function png(w: number, h: number): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    let crc = 0xffffffff;
    for (const b of body) crc = crcTable[(crc ^ b) & 255]! ^ (crc >>> 8);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const end = Buffer.alloc(4);
    end.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
    return Buffer.concat([len, body, end]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 0, 0, 0, 0], 8);
  const raw = randomBytes((w + 1) * h);
  for (let y = 0; y < h; y++) raw[y * (w + 1)] = 0;
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", head),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
