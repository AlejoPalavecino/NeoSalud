import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasDb } from "./db";

// Migración del corte 3 (MEC-B, docs/12 D14–D22) sobre una base con fichas en el formato anterior:
// hipoglucemia, ecocardiograma y neuroimagen como preguntas únicas, con «Sí», «No», «Desconocido» y
// vacío. Usa una base propia: aplica las migraciones previas, carga el estado viejo y aplica la nueva.
// Solo casos ficticios.

const DIR = "prisma/migrations";
const TARGET = "20261210130000_cronologias_mec_b";
const all = readdirSync(DIR)
  .filter((d) => /^\d{14}_/.test(d))
  .sort();
const sql = (d: string) => readFileSync(join(DIR, d, "migration.sql"), "utf8");

describe.skipIf(!hasDb)("migración del corte 3: preguntas únicas a cronologías", () => {
  const url = new URL(process.env.TEST_DATABASE_URL ?? "postgresql://x@localhost/x");
  const dbName = `${url.pathname.slice(1)}_mig_mec_b`;
  const admin = new Client({
    connectionString: Object.assign(new URL(url), { pathname: "/postgres" }).toString(),
  });
  const db = new Client({
    connectionString: Object.assign(new URL(url), { pathname: `/${dbName}` }).toString(),
  });
  const A = (n: number) => `00000000-0000-0000-0000-00000000030${n}`;
  const section = (n: number, id: string, data: object) =>
    db.query(
      `INSERT INTO record_sections ("admissionId", section, data, "updatedAt") VALUES ($1, $2, $3, now())`,
      [A(n), id, JSON.stringify(data)],
    );

  beforeAll(async () => {
    await admin.connect();
    await admin.query(`DROP DATABASE IF EXISTS "${dbName}"`);
    await admin.query(`CREATE DATABASE "${dbName}"`);
    await db.connect();
    for (const d of all.slice(0, all.indexOf(TARGET))) await db.query(sql(d));

    await db.query(
      `INSERT INTO patients (id, "fullName", "updatedAt") VALUES ('00000000-0000-0000-0000-000000000003', 'RN Ficticio', now())`,
    );
    for (const n of [1, 2, 3, 4])
      await db.query(
        `INSERT INTO admissions (id, code, "patientId", status, "updatedAt")
         VALUES ($1, $2, '00000000-0000-0000-0000-000000000003', 'hospitalizado', now())`,
        [A(n), `NEO-2026-00030${n}`],
      );

    // 1: todo «Sí», con hallazgos y ductus tratado sin cierre invasivo.
    await section(1, "h-hemato", { thrombocytopenia: "No", hypoglycemia: "Sí" });
    await section(1, "h-cardio", {
      "cardio.echo": "Sí",
      "cardio.chd": "No",
      "cardio.dap": "Sí",
      "cardio.dapMed": "Ibuprofeno",
      "cardio.dapInvasive": "No",
    });
    await section(1, "h-neuroimg", {
      "neuro.usDone": "Sí",
      "neuro.cranialUs": "HIV grado II",
      "neuro.mriDone": "Sí",
      "neuro.mri": "LMPV focal",
      "neuro.hydrocephalus": "No",
    });
    // 2: respuestas «No» y «Desconocido»: quedan como respuesta anterior, sin eventos (D14).
    await section(2, "h-hemato", { hypoglycemia: "No" });
    await section(2, "h-cardio", {
      "cardio.echo": "Desconocido",
      "cardio.chd": "Sí",
      "cardio.chdDetail": "CIV",
    });
    await section(2, "h-neuroimg", { "neuro.usDone": "No", "neuro.mriDone": "No consignado" });
    // 3: ecocardiograma «Sí» con ductus «No» y droga «No» (pasa a «Ninguno»), ecografía sin hallazgo.
    await section(3, "h-cardio", { "cardio.echo": "Sí", "cardio.dap": "No", "cardio.dapMed": "No" });
    await section(3, "h-neuroimg", { "neuro.usDone": "Sí" });
    // 4: sin respuestas en esas preguntas: no se crea nada.
    await section(4, "h-hemato", { thrombocytopenia: "Sí" });

    await db.query(sql(TARGET));
  }, 60_000);

  afterAll(async () => {
    await db.end();
    await admin.query(`DROP DATABASE IF EXISTS "${dbName}"`);
    await admin.end();
  });

  const events = async (n: number) =>
    (
      await db.query(
        `SELECT kind, data, "occurredOn" FROM clinical_events WHERE "admissionId" = $1 ORDER BY kind, data::text`,
        [A(n)],
      )
    ).rows as { kind: string; data: Record<string, string>; occurredOn: Date | null }[];
  const sectionData = async (n: number, id: string) =>
    (await db.query(`SELECT data FROM record_sections WHERE "admissionId" = $1 AND section = $2`, [A(n), id]))
      .rows[0]?.data as Record<string, string> | undefined;

  it("«Sí» pasa a un evento sin fecha, marcado como migrado, con lo que estaba cargado", async () => {
    expect(await events(1)).toEqual([
      {
        kind: "cardio",
        data: { echo: "Sí", dap: "Sí", dapTx: "Ibuprofeno", dapInvasive: "No", migrated: "Sí" },
        occurredOn: null,
      },
      { kind: "metab", data: { alteration: "Hipoglucemia", migrated: "Sí" }, occurredOn: null },
      {
        kind: "neuroimg",
        data: { type: "Ecografía cerebral", usFinding: "HIV grado II", migrated: "Sí" },
        occurredOn: null,
      },
      {
        kind: "neuroimg",
        data: { type: "Resonancia magnética", mriFinding: "LMPV focal", migrated: "Sí" },
        occurredOn: null,
      },
    ]);
    // Ningún n.º de ciclo inventado (D17).
    expect((await events(1))[0]!.data.dapCycle).toBeUndefined();
  });

  it("las preguntas viejas salen de sus secciones; lo demás queda", async () => {
    expect(await sectionData(1, "h-hemato")).toEqual({ thrombocytopenia: "No" });
    expect(await sectionData(1, "h-cardio")).toEqual({ "cardio.chd": "No" });
    expect(await sectionData(1, "h-neuroimg")).toEqual({ "neuro.hydrocephalus": "No" });
    expect(await sectionData(2, "h-cardio")).toEqual({ "cardio.chd": "Sí", "cardio.chdDetail": "CIV" });
    expect(await sectionData(2, "h-neuroimg")).toEqual({});
    expect(await sectionData(1, "_prior")).toBeUndefined();
  });

  it("otra respuesta no crea eventos: queda tal cual como respuesta anterior (D14)", async () => {
    expect(await events(2)).toEqual([]);
    expect(await sectionData(2, "_prior")).toEqual({
      hypoglycemia: "No",
      "cardio.echo": "Desconocido",
      "neuro.usDone": "No",
      "neuro.mriDone": "No consignado",
    });
  });

  it("la droga «No» pasa a «Ninguno» y un hallazgo vacío queda sin dato", async () => {
    expect(await events(3)).toEqual([
      { kind: "cardio", data: { echo: "Sí", dap: "No", dapTx: "Ninguno", migrated: "Sí" }, occurredOn: null },
      { kind: "neuroimg", data: { type: "Ecografía cerebral", migrated: "Sí" }, occurredOn: null },
    ]);
  });

  it("sin respuestas no crea nada", async () => {
    expect(await events(4)).toEqual([]);
    expect(await sectionData(4, "_prior")).toBeUndefined();
    expect(await sectionData(4, "h-hemato")).toEqual({ thrombocytopenia: "Sí" });
  });
});
