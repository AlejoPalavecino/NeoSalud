-- CreateEnum
CREATE TYPE "AdmissionStatus" AS ENUM ('ingreso_incompleto', 'hospitalizado', 'egresado', 'fallecido');

-- CreateEnum
CREATE TYPE "DocumentKind" AS ENUM ('admission', 'epicrisis');

-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM ('draft', 'validated', 'amended');

-- CreateTable
CREATE TABLE "sectors" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "sectors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "patients" (
    "id" UUID NOT NULL,
    "fullName" TEXT NOT NULL,
    "hc" TEXT,
    "sex" TEXT,
    "birthDate" DATE,
    "motherName" TEXT,
    "motherDni" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "patients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admission_counters" (
    "year" INTEGER NOT NULL,
    "last" INTEGER NOT NULL,

    CONSTRAINT "admission_counters_pkey" PRIMARY KEY ("year")
);

-- CreateTable
CREATE TABLE "admissions" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "patientId" UUID NOT NULL,
    "status" "AdmissionStatus" NOT NULL DEFAULT 'ingreso_incompleto',
    "sectorId" TEXT,
    "admitDate" DATE,
    "dischargeDate" DATE,
    "gaWeeks" INTEGER,
    "gaDays" INTEGER,
    "birthWeight" INTEGER,
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sector_stays" (
    "id" UUID NOT NULL,
    "admissionId" UUID NOT NULL,
    "sectorId" TEXT NOT NULL,
    "startAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endAt" TIMESTAMP(3),
    "reason" TEXT,
    "byUserId" UUID,

    CONSTRAINT "sector_stays_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "record_sections" (
    "admissionId" UUID NOT NULL,
    "section" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "schemaVersion" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" UUID,

    CONSTRAINT "record_sections_pkey" PRIMARY KEY ("admissionId","section")
);

-- CreateTable
CREATE TABLE "clinical_events" (
    "id" UUID NOT NULL,
    "admissionId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "occurredOn" DATE,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" UUID,

    CONSTRAINT "clinical_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinical_documents" (
    "id" UUID NOT NULL,
    "admissionId" UUID NOT NULL,
    "kind" "DocumentKind" NOT NULL,
    "status" "DocumentStatus" NOT NULL DEFAULT 'draft',
    "body" TEXT NOT NULL,
    "snapshot" JSONB,
    "validatedById" UUID,
    "validatedAt" TIMESTAMP(3),
    "contentSha256" TEXT,
    "amendReason" TEXT,
    "supersedesId" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clinical_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "institution_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "name" TEXT NOT NULL DEFAULT 'Servicio de Neonatología',
    "kaiserVersion" TEXT NOT NULL DEFAULT '2024',
    "eosIncidence" DOUBLE PRECISION,
    "sessionIdleMin" INTEGER NOT NULL DEFAULT 30,

    CONSTRAINT "institution_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "role" "Role" NOT NULL,
    "permission" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role","permission")
);

-- CreateIndex
CREATE INDEX "patients_hc_idx" ON "patients"("hc");

-- CreateIndex
CREATE INDEX "patients_motherDni_idx" ON "patients"("motherDni");

-- CreateIndex
CREATE UNIQUE INDEX "admissions_code_key" ON "admissions"("code");

-- CreateIndex
CREATE INDEX "admissions_status_idx" ON "admissions"("status");

-- CreateIndex
CREATE INDEX "admissions_admitDate_idx" ON "admissions"("admitDate");

-- CreateIndex
CREATE INDEX "sector_stays_admissionId_idx" ON "sector_stays"("admissionId");

-- CreateIndex
CREATE INDEX "clinical_events_admissionId_kind_idx" ON "clinical_events"("admissionId", "kind");

-- CreateIndex
CREATE INDEX "clinical_documents_admissionId_kind_idx" ON "clinical_documents"("admissionId", "kind");

-- AddForeignKey
ALTER TABLE "admissions" ADD CONSTRAINT "admissions_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admissions" ADD CONSTRAINT "admissions_sectorId_fkey" FOREIGN KEY ("sectorId") REFERENCES "sectors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sector_stays" ADD CONSTRAINT "sector_stays_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "admissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sector_stays" ADD CONSTRAINT "sector_stays_sectorId_fkey" FOREIGN KEY ("sectorId") REFERENCES "sectors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_sections" ADD CONSTRAINT "record_sections_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "admissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinical_events" ADD CONSTRAINT "clinical_events_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "admissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinical_documents" ADD CONSTRAINT "clinical_documents_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "admissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Documento firmado: inmutable (docs/10 §3). Una corrección es una fila nueva («amended») que
-- apunta a la anterior. Solo se permite marcar el firmado como reemplazado (status → amended).
CREATE FUNCTION clinical_documents_firmado_inmutable() RETURNS trigger AS $$
BEGIN
  IF OLD.status = 'validated' THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'Un documento firmado no se borra' USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF NEW.status = 'amended' AND NEW.body = OLD.body AND NEW."contentSha256" IS NOT DISTINCT FROM OLD."contentSha256"
       AND NEW."validatedById" IS NOT DISTINCT FROM OLD."validatedById"
       AND NEW."validatedAt" IS NOT DISTINCT FROM OLD."validatedAt" THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Un documento firmado no se modifica: se enmienda con una versión nueva'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF OLD.status = 'amended' THEN
    RAISE EXCEPTION 'Un documento enmendado no se modifica' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER clinical_documents_firmado
  BEFORE UPDATE OR DELETE ON "clinical_documents"
  FOR EACH ROW EXECUTE FUNCTION clinical_documents_firmado_inmutable();

-- Parámetros del servicio: una sola fila.
ALTER TABLE "institution_settings" ADD CONSTRAINT institution_settings_una_fila CHECK (id = 1);
INSERT INTO "institution_settings" (id) VALUES (1) ON CONFLICT DO NOTHING;
