import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasDb } from "./db";

// Migración «niveles_cuidado» sobre una base con datos de la versión anterior (sectores UCIN,
// Intermedios, Pre-alta y Aislamiento). Usa una base propia: aplica las migraciones previas, carga el
// estado viejo, aplica la nueva y revisa el resultado.

const DIR = "prisma/migrations";
const TARGET = "20261203150000_niveles_cuidado";
const all = readdirSync(DIR)
  .filter((d) => /^\d{14}_/.test(d))
  .sort();
const sql = (d: string) => readFileSync(join(DIR, d, "migration.sql"), "utf8");

describe.skipIf(!hasDb)("migración a niveles de cuidado", () => {
  const url = new URL(process.env.TEST_DATABASE_URL ?? "postgresql://x@localhost/x");
  const dbName = `${url.pathname.slice(1)}_mig_niveles`;
  const admin = new Client({
    connectionString: Object.assign(new URL(url), { pathname: "/postgres" }).toString(),
  });
  const db = new Client({
    connectionString: Object.assign(new URL(url), { pathname: `/${dbName}` }).toString(),
  });

  const adm = (id: string, code: string, status: string, sector: string, ga: number | null, admit: string) =>
    db.query(
      `INSERT INTO admissions (id, code, "patientId", status, "sectorId", "gaWeeks", "admitDate", "updatedAt")
       VALUES ($1, $2, '00000000-0000-0000-0000-000000000001', $3, $4, $5, $6, now())`,
      [id, code, status, sector, ga, admit],
    );
  const stay = (
    adm: string,
    sector: string,
    start: string,
    end: string | null,
    reason: string | null = null,
  ) =>
    db.query(
      `INSERT INTO sector_stays (id, "admissionId", "sectorId", "startAt", "endAt", reason)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5)`,
      [adm, sector, start, end, reason],
    );
  const A = (n: number) => `00000000-0000-0000-0000-00000000010${n}`;

  beforeAll(async () => {
    await admin.connect();
    await admin.query(`DROP DATABASE IF EXISTS "${dbName}"`);
    await admin.query(`CREATE DATABASE "${dbName}"`);
    await db.connect();
    for (const d of all.slice(0, all.indexOf(TARGET))) await db.query(sql(d));

    await db.query(`INSERT INTO sectors (id, name, capacity, "sortOrder") VALUES
      ('UCIN', 'UCIN (Cuidados Intensivos)', 8, 0), ('Intermedios', 'Cuidados Intermedios', 10, 1),
      ('Pre-alta', 'Pre-alta / Engorde', 6, 2), ('Aislamiento', 'Aislamiento Neonatal', 3, 3),
      ('NeoX', 'Sector propio', 2, 4)`);
    await db.query(
      `INSERT INTO patients (id, "fullName", "updatedAt") VALUES ('00000000-0000-0000-0000-000000000001', 'RN Ficticio', now())`,
    );
    // 1. UCIN → Aislamiento (hoy aislado, 28 sem): queda UCI, en aislamiento, sin un cambio de nivel falso.
    await adm(A(1), "NEO-2026-000101", "hospitalizado", "Aislamiento", 28, "2026-11-01");
    await stay(A(1), "UCIN", "2026-11-01T12:00:00Z", "2026-11-10T02:00:00Z");
    await stay(A(1), "Aislamiento", "2026-11-10T02:00:00Z", null, "Hisopado positivo");
    // 2. Solo Aislamiento, 33 sem: UTI1 por EG.
    await adm(A(2), "NEO-2026-000102", "hospitalizado", "Aislamiento", 33, "2026-11-20");
    await stay(A(2), "Aislamiento", "2026-11-20T12:00:00Z", null);
    // 3. Intermedios → Pre-alta, egresado.
    await adm(A(3), "NEO-2026-000103", "egresado", "Pre-alta", 35, "2026-10-01");
    await stay(A(3), "Intermedios", "2026-10-01T12:00:00Z", "2026-10-10T12:00:00Z");
    await stay(A(3), "Pre-alta", "2026-10-10T12:00:00Z", "2026-10-20T12:00:00Z");
    // 4. Egresado que pasó por Aislamiento en el medio: no queda en aislamiento.
    await adm(A(4), "NEO-2026-000104", "egresado", "Pre-alta", 30, "2026-09-01");
    await stay(A(4), "Intermedios", "2026-09-01T12:00:00Z", "2026-09-05T12:00:00Z", "Ingreso");
    await stay(A(4), "Aislamiento", "2026-09-05T12:00:00Z", "2026-09-09T12:00:00Z");
    await stay(A(4), "Pre-alta", "2026-09-09T12:00:00Z", "2026-09-20T12:00:00Z");
    // 5. Ingreso incompleto en Aislamiento, sin EG ni períodos: UTI2.
    await adm(A(5), "NEO-2026-000105", "ingreso_incompleto", "Aislamiento", null, "2026-12-01");
    // 6. Sector propio: no se toca.
    await adm(A(6), "NEO-2026-000106", "hospitalizado", "NeoX", 39, "2026-12-01");

    await db.query(sql(TARGET));
  }, 60_000);

  afterAll(async () => {
    await db.end();
    await admin.query(`DROP DATABASE IF EXISTS "${dbName}"`);
    await admin.end();
  });

  const admission = async (n: number) =>
    (
      await db.query(
        `SELECT "sectorId", "isolationActive", "isolationType", "isolationReason",
                to_char("isolationSince", 'YYYY-MM-DD') AS since
           FROM admissions WHERE id = $1`,
        [A(n)],
      )
    ).rows[0];
  const stays = async (n: number) =>
    (
      await db.query(
        `SELECT "sectorId", "endAt" IS NULL AS open, reason FROM sector_stays
          WHERE "admissionId" = $1 ORDER BY "startAt"`,
        [A(n)],
      )
    ).rows.map((r) => [r.sectorId, r.open, r.reason]);

  it("deja los cuatro niveles con rank y borra los sectores viejos; el sector propio sigue", async () => {
    const { rows } = await db.query(`SELECT id, name, rank, capacity FROM sectors ORDER BY rank, id`);
    expect(rows.map((r) => [r.id, r.name, r.rank, r.capacity])).toEqual([
      ["UCI", "UCI", 1, 6],
      ["UTI1", "UTI 1", 2, 8],
      ["UTI2", "UTI 2", 3, 8],
      ["CE", "Cuidados especiales", 4, 6],
      ["NeoX", "Sector propio", 99, 2],
    ]);
  });

  it("UCIN → Aislamiento: UCI en aislamiento activo, un solo período UCI abierto", async () => {
    expect(await admission(1)).toMatchObject({
      sectorId: "UCI",
      isolationActive: true,
      isolationType: null,
      since: "2026-11-09", // 02:00 UTC = 23:00 del día anterior en Argentina
    });
    expect((await admission(1)).isolationReason).toContain("completar tipo y motivo");
    expect(await stays(1)).toEqual([["UCI", true, "Pasó por el sector Aislamiento"]]);
  });

  it("solo Aislamiento: nivel por EG y aislamiento activo", async () => {
    expect(await admission(2)).toMatchObject({
      sectorId: "UTI1",
      isolationActive: true,
      since: "2026-11-20",
    });
    expect(await stays(2)).toEqual([["UTI1", true, "Antes: sector Aislamiento"]]);
    expect(await admission(5)).toMatchObject({
      sectorId: "UTI2",
      isolationActive: true,
      since: "2026-12-01",
    });
  });

  it("egresados: equivalencias directas y sin aislamiento activo", async () => {
    expect(await admission(3)).toMatchObject({ sectorId: "CE", isolationActive: false });
    expect(await stays(3)).toEqual([
      ["UTI2", false, null],
      ["CE", false, null],
    ]);
    expect(await admission(4)).toMatchObject({ sectorId: "CE", isolationActive: false });
    expect(await stays(4)).toEqual([
      ["UTI2", false, "Ingreso · Pasó por el sector Aislamiento"],
      ["CE", false, null],
    ]);
  });

  it("el sector propio conserva sus internados", async () => {
    expect(await admission(6)).toMatchObject({ sectorId: "NeoX", isolationActive: false });
  });
});
