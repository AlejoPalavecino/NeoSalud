-- Plantilla «Indicaciones al alta» (docs/12 PED-18): tipo nuevo («discharge») que precarga las
-- indicaciones del egreso. Texto de ejemplo («example») hasta recibir el del servicio (M8).
-- No toca plantillas existentes; si ya hay una con este id, no se pisa.
INSERT INTO "indication_templates" ("id", "name", "text", "kind", "levels", "requires", "modalities", "active", "example", "sortOrder", "updatedAt")
VALUES ('tpl-alta', 'Indicaciones al alta', 'Lactancia materna a demanda; si no es posible, fórmula según indicación.
Control pediátrico a las 48–72 h del alta y luego según calendario.
Seguimiento en consultorio de alto riesgo: _____
Pesquisas pendientes: _____
Consultar por guardia ante fiebre, rechazo del alimento, ictericia, dificultad respiratoria o somnolencia.
Dormir boca arriba, en su cuna, sin objetos blandos.', 'discharge', ARRAY[]::TEXT[], NULL, ARRAY[]::TEXT[], true, true,
  (SELECT COALESCE(MAX("sortOrder"), 0) + 1 FROM "indication_templates"), now())
ON CONFLICT ("id") DO NOTHING;
