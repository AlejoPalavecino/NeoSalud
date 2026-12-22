-- Pedidos del médico del 15/12/2026 (docs/13, corte 3, PED-29), igual que la maqueta (migrateNeuroV3).
-- El tratamiento de la dilatación ventricular posthemorrágica (antes «hidrocefalia», misma clave) pasa de
-- una opción a una lista: «Sin cirugía» es ahora «Sin dispositivo» y cualquier otro valor se conserva tal
-- cual, como único elemento. Lo vacío queda sin dato. No se deduce nada más.
-- Los documentos no se tocan: su foto se interpreta al compararla (computeDraftDiff).

UPDATE "record_sections" SET
  "data" = CASE
    WHEN "data"->>'neuro.hydroSurgery' = '' THEN "data" - 'neuro.hydroSurgery'
    ELSE jsonb_set("data", '{neuro.hydroSurgery}', jsonb_build_array(
      CASE "data"->>'neuro.hydroSurgery'
        WHEN 'Sin cirugía' THEN 'Sin dispositivo'
        ELSE "data"->>'neuro.hydroSurgery'
      END))
  END,
  "version" = "version" + 1
WHERE "section" = 'h-neuroimg' AND jsonb_typeof("data"->'neuro.hydroSurgery') = 'string';
