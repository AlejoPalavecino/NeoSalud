-- Pedidos del médico del 10/12/2026 (docs/12, corte 1), igual que la maqueta.
--
-- 1. Plantillas de indicaciones con el texto del servicio (PED-08). Los modelos UCI, UTI y Básico y el
--    complemento «Respiratorio» que siguen con el texto de ejemplo SIN editar pasan al texto del
--    servicio (se conservan nombre y activa); los editados se respetan. «Respiratorio» suma ahora el
--    bloque de la modalidad actual: se agregan los bloques VMI, VNI, CNAF y naricera («resp-block»).
-- 2. Hematología (PED-15): la pestaña se divide en secciones (grupo y Coombs, transfusiones,
--    hiperbilirrubinemia, otras alteraciones). Los datos guardados pasan a su sección nueva. Fototerapia
--    «Sí» implica hiperbilirrubinemia «Sí»; con «No» no se deduce nada (queda sin responder).
-- Los documentos firmados no cambian (se enmiendan con versión nueva).

-- AlterTable
ALTER TABLE "indication_templates" ADD COLUMN "modalities" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

UPDATE "indication_templates" SET "text" = 'FEN (fluidos, electrolitos y nutrición):
Régimen cero / VE trófico / VE _____ ml/kg/día, con LH / LB / fórmula _____.
PHP _____ ml/kg/día, con flujo de Dx _____ mg/kg/min; con / sin electrolitos; por AVP hasta disponer de vía central / CVU / PICC.
CUA: SF al medio / al tercio, _____ ml/kg/día.
VT _____ ml/kg/día.
Cuidados de enfermería UCI y cuidados especiales:
Incubadora en ATN y humedad según protocolo / cuna radiante.
Monitoreo cardiorrespiratorio continuo con monitor multiparamétrico.
Saturometría continua / pre y posductal.
SpO2 objetivo: 90–94 % / 92–95 % / >95 %.
Balance hídrico cada 12 h; ritmo diurético cada 6 / 12 h; peso diario.
Alarmas de PA (límite inferior, p3): TAS <_____ / TAD <_____ / PAM <_____ mmHg.
Cuidados de SOG / TET / interfaz de CPAP / naricera / sonda vesical.
Indicaciones farmacológicas:
Cafeína: carga _____ mg/kg; mantenimiento _____ mg/kg/día, cada 24 h.
Antibióticos de primera línea luego de obtener cultivos, según protocolos del servicio.
Surfactante endotraqueal por LISA / INSURE / TET, según protocolo del servicio.
Otros: bolo de Dx / BIC de DVA / BIC de sedoanalgesia: _____.
Exámenes:
Rx de tórax AP y lateral.
Dx al ingreso.
Hto, Dx y gases arteriales a las 2 h de vida.
Hemocultivos × 2.
Hemograma y PCR a las 12 h de vida.
Ecografía cerebral según protocolo del servicio.
Ecocardiografía.', "example" = false
WHERE "id" = 'tpl-uci' AND "text" = 'Incubadora de doble pared con humedad según protocolo; normotermia 36,5–37,5 °C.
Monitorización multiparamétrica continua (FC, FR, SatO2, TA).
Plan hídrico y aporte de glucosa según peso y días de vida; NPT precoz.
Accesos vasculares centrales según necesidad; control radiológico de posición.
Balance de ingresos y egresos cada 6 h.';

UPDATE "indication_templates" SET "text" = 'FEN (fluidos, electrolitos y nutrición):
Régimen cero / VE trófico / VE _____ ml/kg/día, con LH / LB / fórmula _____.
Alimentación por succión / SOG / SNG; intermitente / continua.
PHP _____ ml/kg/día, con flujo de Dx _____ mg/kg/min; con / sin electrolitos; por AVP / CVU / PICC.
NPT solicitada.
VT _____ ml/kg/día.
Cuidados de enfermería y cuidados especiales:
Incubadora en ATN / cuna.
UTI 1: monitoreo cardiorrespiratorio continuo con monitor multiparamétrico.
UTI 2: monitoreo y frecuencia de controles: _____.
Saturometría continua.
SpO2 objetivo: 90–94 % / 92–95 % / >95 %.
Balance hídrico cada 12 h; ritmo diurético cada 12 h; peso diario.
Cuidados de SOG / SNG / naricera / interfaz de CNAF / AVP / vía central.
Otros cuidados / kinesiología / fonoaudiología: _____.
Indicaciones farmacológicas:
Medicación según patología de ingreso: _____.
Cafeína: _____ mg/kg/día, cada 24 h.
Antibióticos de primera línea según protocolo.
Exámenes, interconsultas y pendientes:
Laboratorio: _____; realizar a las _____ h.
Imágenes: _____.
Interconsultas: _____.
Pendientes: _____.', "example" = false
WHERE "id" = 'tpl-uti' AND "text" = 'Incubadora o servocuna con control térmico.
Monitorización de FC y SatO2.
Alimentación enteral progresiva con leche materna según tolerancia.
Control de peso diario.';

UPDATE "indication_templates" SET "text" = 'FEN (fluidos, electrolitos y nutrición):
Pecho a libre demanda / VE _____ ml/kg/día, con LH / LB / fórmula _____.
Alimentación por succión / SOG / SNG; gavage intermitente.
Fortificación: _____.
VT _____ ml/kg/día.
Cuidados de enfermería y cuidados especiales:
Cuna; control de termorregulación.
Control de signos vitales cada _____ h.
Registro de alimentación, diuresis y deposiciones.
Peso diario.
Cuidados de SOG / SNG.
Fototerapia convencional según protocolo.
Otros cuidados / fonoaudiología: _____.
Indicaciones farmacológicas:
Medicación según patología de ingreso: _____.
Suplementos: _____.
Exámenes, interconsultas y pendientes:
Laboratorio: _____; realizar a las _____ h.
Imágenes: _____.
Interconsultas: _____.
Pendientes: _____.', "example" = false
WHERE "id" = 'tpl-basico' AND "text" = 'Cuna con control de temperatura por turno.
Control de signos vitales por turno.
Alimentación a demanda con lactancia materna; apoyo a la madre.
Control de peso diario.';

UPDATE "indication_templates" SET "text" = '', "example" = false
WHERE "id" = 'tpl-resp' AND "text" = 'Soporte respiratorio según modalidad indicada; SatO2 objetivo 90–95 %.
Gases en sangre según evolución.
Radiografía de tórax según indicación clínica.
Aspiración de secreciones según necesidad.';

-- Bloques de «Respiratorio», justo después del complemento (corre el orden de los que siguen).
UPDATE "indication_templates" SET "sortOrder" = "sortOrder" + 4
WHERE "sortOrder" > COALESCE((SELECT "sortOrder" FROM "indication_templates" WHERE "id" = 'tpl-resp'), 2147483000);
INSERT INTO "indication_templates" ("id", "name", "text", "kind", "levels", "requires", "modalities", "active", "example", "sortOrder", "updatedAt")
VALUES ('tpl-resp-vmi', 'Respiratorio · VMI', 'Soporte respiratorio · VMI:
A/C con VG _____ ml/kg; PEEP _____ cmH2O; PIM máxima _____ cmH2O; FR _____/min; Ti _____ s; flujo 6 l/min; FiO2 para saturación objetivo.
Alarmas: VMR máximo _____ l/min; VMR mínimo _____ l/min; FR >_____/min.', 'resp-block', ARRAY[]::TEXT[], NULL, ARRAY['VMC', 'VAFO', 'ECMO'], true, false,
  COALESCE((SELECT "sortOrder" FROM "indication_templates" WHERE "id" = 'tpl-resp'), (SELECT COALESCE(MAX("sortOrder"), 0) FROM "indication_templates")) + 1, now())
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "indication_templates" ("id", "name", "text", "kind", "levels", "requires", "modalities", "active", "example", "sortOrder", "updatedAt")
VALUES ('tpl-resp-vni', 'Respiratorio · VNI', 'Soporte respiratorio · VNI:
CPAP / NIPPV: PEEP _____ cmH2O; PIM _____ cmH2O; FR _____/min; flujo 8 l/min; Ti _____ s; FiO2 para saturación objetivo.', 'resp-block', ARRAY[]::TEXT[], NULL, ARRAY['CPAP', 'NIPPV', 'BiPAP'], true, false,
  COALESCE((SELECT "sortOrder" FROM "indication_templates" WHERE "id" = 'tpl-resp'), (SELECT COALESCE(MAX("sortOrder"), 0) FROM "indication_templates")) + 2, now())
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "indication_templates" ("id", "name", "text", "kind", "levels", "requires", "modalities", "active", "example", "sortOrder", "updatedAt")
VALUES ('tpl-resp-cnaf', 'Respiratorio · CNAF', 'Soporte respiratorio · CNAF:
Flujo _____ l/min; FiO2 para saturación objetivo.', 'resp-block', ARRAY[]::TEXT[], NULL, ARRAY['CNAF'], true, false,
  COALESCE((SELECT "sortOrder" FROM "indication_templates" WHERE "id" = 'tpl-resp'), (SELECT COALESCE(MAX("sortOrder"), 0) FROM "indication_templates")) + 3, now())
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "indication_templates" ("id", "name", "text", "kind", "levels", "requires", "modalities", "active", "example", "sortOrder", "updatedAt")
VALUES ('tpl-resp-cn', 'Respiratorio · Naricera de bajo flujo', 'Soporte respiratorio · Naricera de bajo flujo:
Flujo _____ l/min; FiO2 para saturación objetivo.', 'resp-block', ARRAY[]::TEXT[], NULL, ARRAY['CN'], true, false,
  COALESCE((SELECT "sortOrder" FROM "indication_templates" WHERE "id" = 'tpl-resp'), (SELECT COALESCE(MAX("sortOrder"), 0) FROM "indication_templates")) + 4, now())
ON CONFLICT ("id") DO NOTHING;

-- Hematología: cada dato a su sección nueva (sin crear filas vacías).
INSERT INTO "record_sections" ("admissionId", "section", "data", "updatedAt")
SELECT "admissionId", 'h-blood', jsonb_strip_nulls(jsonb_build_object('coombs', "data"->'coombs')), now()
FROM "record_sections" WHERE "section" = 'h-hemato' AND "data" ? 'coombs'
ON CONFLICT ("admissionId", "section") DO UPDATE
SET "data" = "record_sections"."data" || EXCLUDED."data", "version" = "record_sections"."version" + 1;

INSERT INTO "record_sections" ("admissionId", "section", "data", "updatedAt")
SELECT "admissionId", 'h-transfusion', jsonb_build_object('transfusionNeeded', "data"->'transfusionNeeded'), now()
FROM "record_sections" WHERE "section" = 'h-hemato' AND "data" ? 'transfusionNeeded'
ON CONFLICT ("admissionId", "section") DO UPDATE
SET "data" = "record_sections"."data" || EXCLUDED."data", "version" = "record_sections"."version" + 1;

INSERT INTO "record_sections" ("admissionId", "section", "data", "updatedAt")
SELECT "admissionId", 'h-bili',
  jsonb_build_object('phototherapy', "data"->'phototherapy')
    || CASE WHEN "data"->>'phototherapy' = 'Sí' THEN '{"hyperbili": "Sí"}'::jsonb ELSE '{}'::jsonb END,
  now()
FROM "record_sections" WHERE "section" = 'h-hemato' AND "data" ? 'phototherapy'
ON CONFLICT ("admissionId", "section") DO UPDATE
SET "data" = "record_sections"."data" || EXCLUDED."data", "version" = "record_sections"."version" + 1;

-- Fototerapia «No» sin hiperbilirrubinemia respondida queda guardada y oculta (rama cerrada): no se
-- deduce la hiperbilirrubinemia ni se borra acá. Si la app la poda al guardar, queda en la auditoría.

UPDATE "record_sections" SET "data" = "data" - 'coombs' - 'transfusionNeeded' - 'phototherapy', "version" = "version" + 1
WHERE "section" = 'h-hemato' AND ("data" ? 'coombs' OR "data" ? 'transfusionNeeded' OR "data" ? 'phototherapy');
