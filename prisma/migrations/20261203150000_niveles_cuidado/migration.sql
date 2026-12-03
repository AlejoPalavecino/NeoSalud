-- Niveles de cuidado (pedido del servicio, 03/12/2026): los pacientes se clasifican por nivel de
-- cuidados y no por sector físico, y el aislamiento pasa a ser una condición de la internación.
--
--   UCIN        → UCI
--   Intermedios → UTI2
--   Pre-alta    → CE
--   Aislamiento → aislamiento activo, en el nivel que corresponda:
--                 el del período anterior de la misma internación; si no tiene, por EG
--                 (< 32 sem UCI · < 35 sem UTI1 · resto o sin dato UTI2).
--
-- Las cunas de cada nivel son provisorias (6/8/8/6, a confirmar con el servicio). Los sectores con otros
-- códigos no se tocan. Las tablas se conservan: «sectors» guarda los niveles y «sector_stays» el
-- recorrido por niveles.

-- AlterTable
ALTER TABLE "sectors" ADD COLUMN "description" TEXT,
ADD COLUMN "rank" INTEGER NOT NULL DEFAULT 99;

-- AlterTable
ALTER TABLE "admissions" ADD COLUMN "isolationActive" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "isolationReason" TEXT,
ADD COLUMN "isolationSince" DATE,
ADD COLUMN "isolationType" TEXT;

-- Los cuatro niveles. Si ya existen (base nueva sembrada antes), solo se completan rank y descripción.
INSERT INTO "sectors" ("id", "name", "description", "rank", "capacity", "sortOrder", "active") VALUES
  ('UCI', 'UCI', 'Unidad de Cuidados Intensivos', 1, 6, 0, true),
  ('UTI1', 'UTI 1', 'Terapia intermedia de alto requerimiento', 2, 8, 1, true),
  ('UTI2', 'UTI 2', 'Terapia intermedia de bajo requerimiento', 3, 8, 2, true),
  ('CE', 'Cuidados especiales', 'Cuidados especiales', 4, 6, 3, true)
ON CONFLICT ("id") DO UPDATE SET "description" = EXCLUDED."description", "rank" = EXCLUDED."rank";

-- Sectores con equivalente directo.
UPDATE "sector_stays" SET "sectorId" = CASE "sectorId"
  WHEN 'UCIN' THEN 'UCI' WHEN 'Intermedios' THEN 'UTI2' WHEN 'Pre-alta' THEN 'CE' END
WHERE "sectorId" IN ('UCIN', 'Intermedios', 'Pre-alta');

UPDATE "admissions" SET "sectorId" = CASE "sectorId"
  WHEN 'UCIN' THEN 'UCI' WHEN 'Intermedios' THEN 'UTI2' WHEN 'Pre-alta' THEN 'CE' END
WHERE "sectorId" IN ('UCIN', 'Intermedios', 'Pre-alta');

-- Internados hoy en Aislamiento: aislamiento activo desde el inicio de ese período (fecha de Argentina).
-- El tipo queda sin dato: no se inventa; el motivo avisa que hay que completarlo.
UPDATE "admissions" a SET
  "isolationActive" = true,
  "isolationType" = NULL,
  "isolationReason" = 'Estaba en el sector Aislamiento antes de los niveles de cuidado: completar tipo y motivo',
  "isolationSince" = COALESCE(
    (SELECT (s."startAt" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
       FROM "sector_stays" s
      WHERE s."admissionId" = a."id" AND s."sectorId" = 'Aislamiento'
      ORDER BY s."startAt" DESC LIMIT 1),
    a."admitDate")
WHERE a."sectorId" = 'Aislamiento' AND a."status" IN ('hospitalizado', 'ingreso_incompleto');

-- Períodos en Aislamiento → nivel del período anterior o, si no hay, por EG. Si queda pegado a un
-- período del mismo nivel, se fusiona con él (no es un cambio de nivel).
DO $$
DECLARE
  st RECORD;
  prev RECORD;
  lvl TEXT;
BEGIN
  FOR st IN
    SELECT s.*, a."gaWeeks" FROM "sector_stays" s JOIN "admissions" a ON a."id" = s."admissionId"
     WHERE s."sectorId" = 'Aislamiento' ORDER BY s."admissionId", s."startAt"
  LOOP
    SELECT * INTO prev FROM "sector_stays"
     WHERE "admissionId" = st."admissionId" AND "startAt" < st."startAt" AND "sectorId" <> 'Aislamiento'
     ORDER BY "startAt" DESC LIMIT 1;
    IF FOUND THEN
      lvl := prev."sectorId";
    ELSE
      lvl := CASE WHEN st."gaWeeks" < 32 THEN 'UCI' WHEN st."gaWeeks" < 35 THEN 'UTI1' ELSE 'UTI2' END;
    END IF;
    IF prev."id" IS NOT NULL AND prev."sectorId" = lvl AND prev."endAt" IS NOT NULL AND prev."endAt" >= st."startAt" THEN
      UPDATE "sector_stays" SET "endAt" = st."endAt",
        "reason" = concat_ws(' · ', "reason", 'Pasó por el sector Aislamiento')
       WHERE "id" = prev."id";
      DELETE FROM "sector_stays" WHERE "id" = st."id";
    ELSE
      UPDATE "sector_stays" SET "sectorId" = lvl,
        "reason" = concat_ws(' · ', st."reason", 'Antes: sector Aislamiento')
       WHERE "id" = st."id";
    END IF;
  END LOOP;
END $$;

-- Internaciones todavía en Aislamiento: el nivel de su último período o, sin períodos, por EG.
UPDATE "admissions" a SET "sectorId" = COALESCE(
  (SELECT s."sectorId" FROM "sector_stays" s WHERE s."admissionId" = a."id" ORDER BY s."startAt" DESC LIMIT 1),
  CASE WHEN a."gaWeeks" < 32 THEN 'UCI' WHEN a."gaWeeks" < 35 THEN 'UTI1' ELSE 'UTI2' END)
WHERE a."sectorId" = 'Aislamiento';

-- Sectores viejos sin referencias.
DELETE FROM "sectors" o
 WHERE o."id" IN ('UCIN', 'Intermedios', 'Pre-alta', 'Aislamiento')
   AND NOT EXISTS (SELECT 1 FROM "admissions" WHERE "sectorId" = o."id")
   AND NOT EXISTS (SELECT 1 FROM "sector_stays" WHERE "sectorId" = o."id");
