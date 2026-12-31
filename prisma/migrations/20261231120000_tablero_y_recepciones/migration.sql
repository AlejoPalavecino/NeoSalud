-- Tablero y recepciones (docs/17 PED-64 y PED-66). Solo agrega columnas y una tabla: no toca datos.

-- AlterTable: origen de las fotos transcriptas y estado del recién nacido a los 28 días.
ALTER TABLE "receptions" ADD COLUMN "photoOrigin" TEXT,
ADD COLUMN "photoPages" INTEGER,
ADD COLUMN "status28" TEXT,
ADD COLUMN "deathDate" DATE;

-- La fecha de fallecimiento solo existe con la respuesta «Fallecido», y al revés.
ALTER TABLE "receptions" ADD CONSTRAINT "receptions_status28_check" CHECK (
    ("status28" IS NULL AND "deathDate" IS NULL)
    OR ("status28" = 'Vivo' AND "deathDate" IS NULL)
    OR ("status28" = 'Fallecido' AND "deathDate" IS NOT NULL)
);

-- CreateTable: cambios de las camas operativas, con la fecha desde la que rigen. Las del principio siguen
-- en institution_settings.serviceBeds.
CREATE TABLE "bed_periods" (
    "startsOn" DATE NOT NULL,
    "beds" INTEGER NOT NULL,

    CONSTRAINT "bed_periods_pkey" PRIMARY KEY ("startsOn"),
    CONSTRAINT "bed_periods_beds_check" CHECK ("beds" >= 0)
);
