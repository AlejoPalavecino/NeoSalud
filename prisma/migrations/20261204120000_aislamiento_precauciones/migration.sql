-- Aislamiento con precauciones combinables (médico, 03/12/2026; decisión D3 del 04/12/2026):
-- Contacto, Gotas, Respiratorio y Protector. Reemplaza el tipo único de la versión anterior.
--
--   Contacto         → {Contacto}
--   Gotas            → {Gotas}
--   Aéreo            → {Respiratorio}
--   Contacto y gotas → {Contacto, Gotas}
--   sin tipo u otro  → {} (sin registrar: no se inventa; el aislamiento sigue activo)

-- AlterTable
ALTER TABLE "admissions" ADD COLUMN "isolationTypes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

UPDATE "admissions" SET "isolationTypes" = CASE "isolationType"
  WHEN 'Contacto' THEN ARRAY['Contacto']
  WHEN 'Gotas' THEN ARRAY['Gotas']
  WHEN 'Aéreo' THEN ARRAY['Respiratorio']
  WHEN 'Contacto y gotas' THEN ARRAY['Contacto', 'Gotas']
  ELSE ARRAY[]::TEXT[]
END
WHERE "isolationType" IS NOT NULL;

ALTER TABLE "admissions" DROP COLUMN "isolationType";
