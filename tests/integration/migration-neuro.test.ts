import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasDb } from "./db";

// Migración del corte 3 de la tercera tanda (docs/13 PED-29): el tratamiento de la dilatación ventricular
// pasa de texto a lista. Base propia con fichas en el formato anterior. Solo casos ficticios.

const DIR = "prisma/migrations";
const TARGET = "20261222120000_neurologia_corte_3";
const all = readdirSync(DIR)
  .filter((d) => /^\d{14}_/.test(d))
  .sort();
const sql = (d: string) => readFileSync(join(DIR, d, "migration.sql"), "utf8");
const KEY = "neuro.hydroSurgery";

describe.skipIf(!hasDb)("migración: tratamiento de la dilatación ventricular a lista", () => {
  const url = new URL(process.env.TEST_DATABASE_URL ?? "postgresql://x@localhost/x");
  const dbName = `${url.pathname.slice(1)}_mig_neuro`;
  const at = (path: string) => Object.assign(new URL(url), { pathname: path }).toString();
  const admin = new Client({ connectionString: at("/postgres") });
  const db = new Client({ connectionString: at(`/${dbName}`) });
  const A = (n: number) => `00000000-0000-0000-0000-00000000040${n}`;
  const PATIENT = "00000000-0000-0000-0000-000000000004";
  const CASES = [
    { [KEY]: "Sin cirugía", "neuro.hydrocephalus": "Sí" },
    { [KEY]: "Derivación ventrículo-peritoneal", "neuro.hydrocephalus": "Sí" },
    { [KEY]: "", "neuro.hydrocephalus": "Sí" },
    { "neuro.hydrocephalus": "No" },
  ];

  beforeAll(async () => {
    await admin.connect();
    await admin.query(`DROP DATABASE IF EXISTS "${dbName}"`);
    await admin.query(`CREATE DATABASE "${dbName}"`);
    await db.connect();
    for (const d of all.slice(0, all.indexOf(TARGET))) await db.query(sql(d));
    await db.query(
      `INSERT INTO patients (id, "fullName", "updatedAt") VALUES ('${PATIENT}', 'RN Ficticio', now())`,
    );
    for (const [n, data] of CASES.entries()) {
      await db.query(
        `INSERT INTO admissions (id, code, "patientId", status, "updatedAt") VALUES ($1, $2, '${PATIENT}', 'hospitalizado', now())`,
        [A(n), `NEO-2026-00040${n}`],
      );
      await db.query(
        `INSERT INTO record_sections ("admissionId", section, data, "updatedAt") VALUES ($1, 'h-neuroimg', $2, now())`,
        [A(n), JSON.stringify(data)],
      );
    }
    await db.query(sql(TARGET));
    // Repetirla no cambia nada: lo que ya es lista no se toca.
    await db.query(sql(TARGET));
  }, 60_000);

  afterAll(async () => {
    await db.end();
    await admin.query(`DROP DATABASE IF EXISTS "${dbName}"`);
    await admin.end();
  });

  it("conserva lo cargado, no inventa y sube la versión una sola vez", async () => {
    const { rows } = await db.query(`SELECT data, version FROM record_sections ORDER BY "admissionId"`);
    expect(rows.map((r) => r.data)).toEqual([
      { [KEY]: ["Sin dispositivo"], "neuro.hydrocephalus": "Sí" },
      { [KEY]: ["Derivación ventrículo-peritoneal"], "neuro.hydrocephalus": "Sí" },
      { "neuro.hydrocephalus": "Sí" },
      { "neuro.hydrocephalus": "No" },
    ]);
    const base = rows[3].version;
    expect(rows.map((r) => r.version - base)).toEqual([1, 1, 1, 0]);
  });
});
