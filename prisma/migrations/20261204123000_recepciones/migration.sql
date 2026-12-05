-- Recepciones (docs/11 PED-05): libro de nacimientos y vínculo con la internación creada con «Internar».
-- Solo agrega tablas: no toca datos existentes.

-- CreateTable
CREATE TABLE "reception_counters" (
    "year" INTEGER NOT NULL,
    "last" INTEGER NOT NULL,

    CONSTRAINT "reception_counters_pkey" PRIMARY KEY ("year")
);

-- CreateTable
CREATE TABLE "receptions" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "birthDate" DATE NOT NULL,
    "birthTime" TEXT,
    "data" JSONB NOT NULL,
    "destination" TEXT NOT NULL,
    "levelId" TEXT,
    "receivedBy" TEXT,
    "source" TEXT NOT NULL DEFAULT 'formulario',
    "admissionId" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "receptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "receptions_code_key" ON "receptions"("code");

-- CreateIndex
CREATE UNIQUE INDEX "receptions_admissionId_key" ON "receptions"("admissionId");

-- CreateIndex
CREATE INDEX "receptions_birthDate_idx" ON "receptions"("birthDate");

-- AddForeignKey
ALTER TABLE "receptions" ADD CONSTRAINT "receptions_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "sectors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receptions" ADD CONSTRAINT "receptions_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "admissions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

