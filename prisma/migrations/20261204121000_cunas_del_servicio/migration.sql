-- Cunas del servicio (médico, 03/12/2026; decisión D2 del 04/12/2026): 12 cunas intercambiables para
-- todo el servicio. Los niveles de cuidado dejan de tener cunas propias (las de cada nivel eran
-- provisorias, «a confirmar»). Con más internados que cunas se avisa; el ingreso no se bloquea.

-- AlterTable
ALTER TABLE "institution_settings" ADD COLUMN "serviceBeds" INTEGER NOT NULL DEFAULT 12,
ADD COLUMN "levelProtocol" TEXT;

-- AlterTable
ALTER TABLE "sectors" DROP COLUMN "capacity";
