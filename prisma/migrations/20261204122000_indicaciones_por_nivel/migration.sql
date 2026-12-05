-- Indicaciones del ingreso (médico, 03/12/2026; decisión D4 del 04/12/2026): un MODELO BASE por nivel
-- (UCI, UTI, Básico) más COMPLEMENTOS que se suman (Respiratorio, solo con soporte respiratorio;
-- Ictericia). Reemplaza las plantillas de ejemplo por patología.
--
--   Plantillas por patología de ejemplo SIN editar  → se borran.
--   Plantillas editadas o propias del servicio      → quedan como complemento (no se pierde texto).
--   Ictericia                                       → complemento (texto nuevo si era el de ejemplo).
--   Ficha con perfil «Ictericia» o propio           → pasa a complemento; el modelo base queda vacío y
--                                                     el borrador toma el del nivel actual.
-- Los documentos firmados no cambian (se enmiendan con versión nueva).

-- AlterTable
ALTER TABLE "indication_templates" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'addon',
ADD COLUMN "levels" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "requires" TEXT;

-- Plantillas de ejemplo por patología, sin editar: se reemplazan (D4).
DELETE FROM "indication_templates" WHERE "id" = 'tpl-prem32' AND "text" = 'Incubadora de doble pared con humedad según protocolo; normotermia 36,5–37,5 °C.
Monitorización continua: FC, FR, SatO2 (objetivo 90–95 %), TA no invasiva.
Soporte respiratorio según evaluación: CPAP / ventilación; surfactante según protocolo.
Plan hídrico inicial 80 mL/kg/día con glucosa; NPT precoz con aminoácidos.
Calostroterapia y estímulo enteral trófico con leche materna cuando esté estable.
Catéteres umbilicales según necesidad; control radiológico de posición.
Ecografía cerebral a las 72 h y a los 7 días.';
DELETE FROM "indication_templates" WHERE "id" = 'tpl-sepsis' AND "text" = 'Control de signos vitales según la recomendación de la calculadora Kaiser.
Hemocultivo antes de iniciar antibióticos, si corresponde.
Antibióticos empíricos según protocolo si el riesgo posterior es ≥ 3/1000 o hay enfermedad clínica.
Alimentación a demanda con lactancia materna si está clínicamente estable.
Reevaluación clínica a las 24 y 48 h.';
DELETE FROM "indication_templates" WHERE "id" = 'tpl-hmd' AND "text" = 'Alimentación precoz dentro de la primera hora (pecho o fórmula).
Glucemias capilares preprandiales a la 1, 3, 6, 12 y 24 h de vida.
Si glucemia < 45 mg/dL: gel de dextrosa / plan de hidratación según protocolo.
Control de calcemia, hematocrito y bilirrubina según clínica.
Ecocardiograma si hay soplo o signos de miocardiopatía.';
DELETE FROM "indication_templates" WHERE "id" = 'tpl-dr' AND "text" = 'Monitorización continua con oximetría pre y posductal.
Oxígeno / CPAP para SatO2 objetivo 91–95 %.
Radiografía de tórax y gases en sangre.
Ayuno inicial y plan de hidratación parenteral; progresar alimentación según evolución.
Score de Silverman cada 4 h.';

-- Ictericia de ejemplo sin editar: texto nuevo del complemento.
UPDATE "indication_templates" SET "name" = 'Ictericia', "text" = 'Bilirrubina total y directa; grupo y factor del RN y de la madre; Coombs directo.
Fototerapia según curvas de riesgo por edad gestacional y horas de vida.
Hidratación y lactancia frecuente; control de peso y diuresis.' WHERE "id" = 'tpl-icter' AND "text" = 'Bilirrubina total y directa; grupo y factor del RN y de la madre; Coombs directo.
Fototerapia según curvas de riesgo por edad gestacional y horas de vida.
Lactancia materna frecuente (8–12 veces por día).
Control de peso diario y de diuresis.';

-- Modelos por nivel y complementos de ejemplo («A confirmar» hasta que el servicio mande los suyos).
INSERT INTO "indication_templates" ("id", "name", "text", "kind", "levels", "requires", "active", "example", "sortOrder", "updatedAt")
VALUES ('tpl-uci', 'Modelo UCI', 'Incubadora de doble pared con humedad según protocolo; normotermia 36,5–37,5 °C.
Monitorización multiparamétrica continua (FC, FR, SatO2, TA).
Plan hídrico y aporte de glucosa según peso y días de vida; NPT precoz.
Accesos vasculares centrales según necesidad; control radiológico de posición.
Balance de ingresos y egresos cada 6 h.', 'base', ARRAY['UCI'], NULL, true, true, -10, now())
ON CONFLICT ("id") DO UPDATE SET "kind" = EXCLUDED."kind", "levels" = EXCLUDED."levels", "requires" = EXCLUDED."requires", "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "indication_templates" ("id", "name", "text", "kind", "levels", "requires", "active", "example", "sortOrder", "updatedAt")
VALUES ('tpl-uti', 'Modelo UTI', 'Incubadora o servocuna con control térmico.
Monitorización de FC y SatO2.
Alimentación enteral progresiva con leche materna según tolerancia.
Control de peso diario.', 'base', ARRAY['UTI1', 'UTI2'], NULL, true, true, -9, now())
ON CONFLICT ("id") DO UPDATE SET "kind" = EXCLUDED."kind", "levels" = EXCLUDED."levels", "requires" = EXCLUDED."requires", "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "indication_templates" ("id", "name", "text", "kind", "levels", "requires", "active", "example", "sortOrder", "updatedAt")
VALUES ('tpl-basico', 'Modelo Básico', 'Cuna con control de temperatura por turno.
Control de signos vitales por turno.
Alimentación a demanda con lactancia materna; apoyo a la madre.
Control de peso diario.', 'base', ARRAY['CE'], NULL, true, true, -8, now())
ON CONFLICT ("id") DO UPDATE SET "kind" = EXCLUDED."kind", "levels" = EXCLUDED."levels", "requires" = EXCLUDED."requires", "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "indication_templates" ("id", "name", "text", "kind", "levels", "requires", "active", "example", "sortOrder", "updatedAt")
VALUES ('tpl-resp', 'Respiratorio', 'Soporte respiratorio según modalidad indicada; SatO2 objetivo 90–95 %.
Gases en sangre según evolución.
Radiografía de tórax según indicación clínica.
Aspiración de secreciones según necesidad.', 'addon', ARRAY[]::TEXT[], 'respSupport', true, true, -7, now())
ON CONFLICT ("id") DO UPDATE SET "kind" = EXCLUDED."kind", "levels" = EXCLUDED."levels", "requires" = EXCLUDED."requires", "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "indication_templates" ("id", "name", "text", "kind", "levels", "requires", "active", "example", "sortOrder", "updatedAt")
VALUES ('tpl-icter', 'Ictericia', 'Bilirrubina total y directa; grupo y factor del RN y de la madre; Coombs directo.
Fototerapia según curvas de riesgo por edad gestacional y horas de vida.
Hidratación y lactancia frecuente; control de peso y diuresis.', 'addon', ARRAY[]::TEXT[], NULL, true, true, -6, now())
ON CONFLICT ("id") DO UPDATE SET "kind" = EXCLUDED."kind", "levels" = EXCLUDED."levels", "requires" = EXCLUDED."requires", "sortOrder" = EXCLUDED."sortOrder";

-- Fichas: el perfil que ya no es un modelo base pasa a complemento (si la plantilla sigue existiendo).
UPDATE "record_sections" r SET "data" = jsonb_set(
    r."data", '{indicationAddons}',
    CASE WHEN EXISTS (SELECT 1 FROM "indication_templates" t WHERE t."id" = r."data"->>'indicationProfile' AND t."kind" = 'addon')
      THEN jsonb_build_array(r."data"->>'indicationProfile') ELSE '[]'::jsonb END)
WHERE r."section" = '_meta'
  AND COALESCE(r."data"->>'indicationProfile', '') <> ''
  AND NOT EXISTS (SELECT 1 FROM "indication_templates" t WHERE t."id" = r."data"->>'indicationProfile' AND t."kind" = 'base');

UPDATE "record_sections" r SET "data" = jsonb_set(r."data", '{indicationProfile}', 'null'::jsonb)
WHERE r."section" = '_meta'
  AND COALESCE(r."data"->>'indicationProfile', '') <> ''
  AND NOT EXISTS (SELECT 1 FROM "indication_templates" t WHERE t."id" = r."data"->>'indicationProfile' AND t."kind" = 'base');
