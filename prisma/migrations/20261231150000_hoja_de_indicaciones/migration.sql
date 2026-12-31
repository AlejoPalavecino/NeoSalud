-- Hoja de indicaciones editable (docs/17 PED-59). Solo agrega una tabla: no toca datos.

-- CreateTable
CREATE TABLE "indication_sheets" (
    "admissionId" UUID NOT NULL,
    "blocks" JSONB,
    "source" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" UUID,

    CONSTRAINT "indication_sheets_pkey" PRIMARY KEY ("admissionId")
);

-- AddForeignKey
ALTER TABLE "indication_sheets" ADD CONSTRAINT "indication_sheets_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "admissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
