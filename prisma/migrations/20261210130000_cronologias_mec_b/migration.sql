-- Pedidos del médico del 10/12/2026 (docs/12, corte 3, MEC-B), igual que la maqueta
-- (maqueta/app.js migrateLegacyAnswers). Tres preguntas únicas pasan a cronologías de eventos:
--
-- 1. Hipoglucemia «Sí» (h-hemato) → un evento metabólico «Hipoglucemia» sin fecha y sin tratamiento
--    respondido (PED-16).
-- 2. Ecografía cerebral / RMN realizada «Sí» (h-neuroimg) → un estudio de neuroimagen sin fecha con el
--    hallazgo que tenía cargado (PED-14).
-- 3. Ecocardiograma realizado «Sí» (h-cardio) → un evento cardiovascular sin fecha con ductus, droga
--    («No» pasa a «Ninguno», sin n.º de ciclo: no se inventa, D17) y cierre invasivo (PED-11). La
--    cardiopatía congénita sigue siendo una pregunta por paciente (D16).
--
-- Cualquier otra respuesta («No», «Desconocido», «No aplica», «No consignado») no crea eventos: queda
-- tal cual como respuesta anterior en la sección «_prior», que ninguna pantalla edita (D14).
-- Los eventos migrados llevan la marca «migrated: Sí» (procedencia, D22): la fecha no es obligatoria al
-- editarlos y la marca se conserva en cada edición. Sin fecha, ordenan al final y piden completarla (D15).
-- Esta migración no escribe la auditoría encadenada (su hash lo calcula la aplicación); la procedencia
-- queda en cada evento y en «_prior». Si la hidrocefalia queda sin estudios, la aplicación la descarta
-- y la audita en el próximo guardado (D20). Los documentos firmados no cambian.

-- 1. Metabólico
INSERT INTO "clinical_events" ("id", "admissionId", "kind", "data", "occurredOn", "updatedAt")
SELECT gen_random_uuid(), "admissionId", 'metab',
  '{"alteration": "Hipoglucemia", "migrated": "Sí"}'::jsonb, NULL, now()
FROM "record_sections" WHERE "section" = 'h-hemato' AND "data"->>'hypoglycemia' = 'Sí';

-- 2. Neuroimagen (el hallazgo vacío queda sin dato)
INSERT INTO "clinical_events" ("id", "admissionId", "kind", "data", "occurredOn", "updatedAt")
SELECT gen_random_uuid(), "admissionId", 'neuroimg',
  jsonb_strip_nulls(jsonb_build_object(
    'type', 'Ecografía cerebral',
    'usFinding', NULLIF("data"->>'neuro.cranialUs', ''),
    'migrated', 'Sí')),
  NULL, now()
FROM "record_sections" WHERE "section" = 'h-neuroimg' AND "data"->>'neuro.usDone' = 'Sí';

INSERT INTO "clinical_events" ("id", "admissionId", "kind", "data", "occurredOn", "updatedAt")
SELECT gen_random_uuid(), "admissionId", 'neuroimg',
  jsonb_strip_nulls(jsonb_build_object(
    'type', 'Resonancia magnética',
    'mriFinding', NULLIF("data"->>'neuro.mri', ''),
    'migrated', 'Sí')),
  NULL, now()
FROM "record_sections" WHERE "section" = 'h-neuroimg' AND "data"->>'neuro.mriDone' = 'Sí';

-- 3. Cardiovascular
INSERT INTO "clinical_events" ("id", "admissionId", "kind", "data", "occurredOn", "updatedAt")
SELECT gen_random_uuid(), "admissionId", 'cardio',
  jsonb_strip_nulls(jsonb_build_object(
    'echo', 'Sí',
    'dap', NULLIF("data"->>'cardio.dap', ''),
    'dapTx', CASE WHEN "data"->>'cardio.dapMed' = 'No' THEN 'Ninguno' ELSE NULLIF("data"->>'cardio.dapMed', '') END,
    'dapInvasive', NULLIF("data"->>'cardio.dapInvasive', ''),
    'migrated', 'Sí')),
  NULL, now()
FROM "record_sections" WHERE "section" = 'h-cardio' AND "data"->>'cardio.echo' = 'Sí';

-- Respuestas anteriores que no pasan a evento (D14), en una sola fila «_prior» por internación.
INSERT INTO "record_sections" ("admissionId", "section", "data", "updatedAt")
SELECT "admissionId", '_prior', jsonb_object_agg("key", "value"), now()
FROM (
  SELECT "admissionId", 'hypoglycemia' AS "key", "data"->'hypoglycemia' AS "value"
  FROM "record_sections" WHERE "section" = 'h-hemato'
    AND COALESCE("data"->>'hypoglycemia', '') NOT IN ('', 'Sí')
  UNION ALL
  SELECT "admissionId", 'cardio.echo', "data"->'cardio.echo'
  FROM "record_sections" WHERE "section" = 'h-cardio'
    AND COALESCE("data"->>'cardio.echo', '') NOT IN ('', 'Sí')
  UNION ALL
  SELECT "admissionId", 'neuro.usDone', "data"->'neuro.usDone'
  FROM "record_sections" WHERE "section" = 'h-neuroimg'
    AND COALESCE("data"->>'neuro.usDone', '') NOT IN ('', 'Sí')
  UNION ALL
  SELECT "admissionId", 'neuro.mriDone', "data"->'neuro.mriDone'
  FROM "record_sections" WHERE "section" = 'h-neuroimg'
    AND COALESCE("data"->>'neuro.mriDone', '') NOT IN ('', 'Sí')
) AS prior
GROUP BY "admissionId"
ON CONFLICT ("admissionId", "section") DO UPDATE
SET "data" = "record_sections"."data" || EXCLUDED."data", "version" = "record_sections"."version" + 1;

-- Las preguntas viejas salen de sus secciones (lo convertido ya está en eventos o en «_prior»).
UPDATE "record_sections" SET "data" = "data" - 'hypoglycemia', "version" = "version" + 1
WHERE "section" = 'h-hemato' AND "data" ? 'hypoglycemia';

UPDATE "record_sections"
SET "data" = "data" - 'cardio.echo' - 'cardio.dap' - 'cardio.dapMed' - 'cardio.dapInvasive',
  "version" = "version" + 1
WHERE "section" = 'h-cardio'
  AND ("data" ?| ARRAY['cardio.echo', 'cardio.dap', 'cardio.dapMed', 'cardio.dapInvasive']);

UPDATE "record_sections"
SET "data" = "data" - 'neuro.usDone' - 'neuro.cranialUs' - 'neuro.mriDone' - 'neuro.mri',
  "version" = "version" + 1
WHERE "section" = 'h-neuroimg'
  AND ("data" ?| ARRAY['neuro.usDone', 'neuro.cranialUs', 'neuro.mriDone', 'neuro.mri']);
