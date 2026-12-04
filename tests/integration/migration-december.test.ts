import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasDb } from "./db";

// Migraciones de los pedidos de diciembre sobre una base con datos de la versión anterior:
// aislamiento con un solo tipo (Contacto, Gotas, Aéreo, Contacto y gotas, sin tipo) y cunas por nivel.
// Usa una base propia: aplica las migraciones previas, carga el estado viejo y aplica las nuevas.

const DIR = "prisma/migrations";
const FIRST = "20261204120000_aislamiento_precauciones";
const TARGETS = [FIRST, "20261204121000_cunas_del_servicio"];
const all = readdirSync(DIR)
  .filter((d) => /^\d{14}_/.test(d))
  .sort();
const sql = (d: string) => readFileSync(join(DIR, d, "migration.sql"), "utf8");

describe.skipIf(!hasDb)("migraciones de diciembre (aislamiento y cunas)", () => {
  const url = new URL(process.env.TEST_DATABASE_URL ?? "postgresql://x@localhost/x");
  const dbName = `${url.pathname.slice(1)}_mig_diciembre`;
  const admin = new Client({
    connectionString: Object.assign(new URL(url), { pathname: "/postgres" }).toString(),
  });
  const db = new Client({
    connectionString: Object.assign(new URL(url), { pathname: `/${dbName}` }).toString(),
  });
  const A = (n: number) => `00000000-0000-0000-0000-00000000020${n}`;
  const adm = (n: number, active: boolean, type: string | null, reason: string | null) =>
    db.query(
      `INSERT INTO admissions (id, code, "patientId", status, "sectorId", "isolationActive", "isolationType",
         "isolationReason", "isolationSince", "updatedAt")
       VALUES ($1, $2, '00000000-0000-0000-0000-000000000002', 'hospitalizado', 'UTI1', $3, $4, $5,
         CASE WHEN $3 THEN DATE '2026-11-20' END, now())`,
      [A(n), `NEO-2026-00020${n}`, active, type, reason],
    );

  beforeAll(async () => {
    await admin.connect();
    await admin.query(`DROP DATABASE IF EXISTS "${dbName}"`);
    await admin.query(`CREATE DATABASE "${dbName}"`);
    await db.connect();
    for (const d of all.slice(0, all.indexOf(FIRST))) await db.query(sql(d));

    await db.query(`UPDATE sectors SET capacity = 9 WHERE id = 'UCI'`);
    await db.query(`UPDATE institution_settings SET name = 'Servicio ficticio' WHERE id = 1`);
    await db.query(
      `INSERT INTO patients (id, "fullName", "updatedAt") VALUES ('00000000-0000-0000-0000-000000000002', 'RN Ficticio', now())`,
    );
    await adm(1, true, "Contacto", "KPC");
    await adm(2, true, "Gotas", null);
    await adm(3, true, "Aéreo", "Sospecha de varicela");
    await adm(4, true, "Contacto y gotas", null);
    // Migrado del sector Aislamiento: activo sin tipo. Sigue activo y sin precaución (no se inventa).
    await adm(5, true, null, "Estaba en el sector Aislamiento: completar tipo y motivo");
    await adm(6, false, null, null);
    // Tipo desconocido (no lo permitía la app, pero se revisa): queda sin precaución registrada.
    await adm(7, true, "Cohorte", null);

    for (const t of TARGETS) await db.query(sql(t));
  }, 60_000);

  afterAll(async () => {
    await db.end();
    await admin.query(`DROP DATABASE IF EXISTS "${dbName}"`);
    await admin.end();
  });

  const iso = async (n: number) =>
    (
      await db.query(
        `SELECT "isolationActive" AS active, "isolationTypes" AS types, "isolationReason" AS reason,
                to_char("isolationSince", 'YYYY-MM-DD') AS since
           FROM admissions WHERE id = $1`,
        [A(n)],
      )
    ).rows[0];

  it("traduce cada tipo viejo a sus precauciones sin tocar motivo ni fecha", async () => {
    expect(await iso(1)).toEqual({ active: true, types: ["Contacto"], reason: "KPC", since: "2026-11-20" });
    expect((await iso(2)).types).toEqual(["Gotas"]);
    expect((await iso(3)).types).toEqual(["Respiratorio"]);
    expect((await iso(4)).types).toEqual(["Contacto", "Gotas"]);
  });

  it("sin tipo o con un tipo desconocido: sigue en aislamiento, sin precaución inventada", async () => {
    expect(await iso(5)).toMatchObject({ active: true, types: [] });
    expect((await iso(5)).reason).toContain("completar tipo y motivo");
    expect(await iso(7)).toMatchObject({ active: true, types: [] });
    expect(await iso(6)).toMatchObject({ active: false, types: [] });
  });

  it("la columna vieja desaparece", async () => {
    const { rows } = await db.query(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'admissions' AND column_name LIKE 'isolation%' ORDER BY 1`,
    );
    expect(rows.map((r) => r.column_name)).toEqual([
      "isolationActive",
      "isolationReason",
      "isolationSince",
      "isolationTypes",
    ]);
  });

  it("cunas: 12 del servicio, sin enlace al protocolo, y los niveles sin cunas propias", async () => {
    const { rows } = await db.query(
      `SELECT name, "serviceBeds", "levelProtocol" FROM institution_settings WHERE id = 1`,
    );
    expect(rows[0]).toEqual({ name: "Servicio ficticio", serviceBeds: 12, levelProtocol: null });
    const cols = await db.query(
      `SELECT 1 FROM information_schema.columns WHERE table_name = 'sectors' AND column_name = 'capacity'`,
    );
    expect(cols.rowCount).toBe(0);
    const levels = await db.query(`SELECT id FROM sectors ORDER BY rank`);
    expect(levels.rows.map((r) => r.id)).toEqual(["UCI", "UTI1", "UTI2", "CE"]);
  });
});
