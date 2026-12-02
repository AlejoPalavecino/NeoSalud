# Feature: Producto · Etapa 6 (estadísticas, exportación e importación)

- **Spec:** #especificacion
- **Design:** #diseno-tecnico
- **Approval:** approved (el usuario pidió seguir con la etapa 6, 02/12/2026)

## Especificacion

Igual a la maqueta (`maqueta/app.js`: `viewEstadisticas`, `viewExportacion`, `viewImportar`), con las decisiones de docs/10 §9:

- **Estadísticas:** filtros (período de ingreso, desenlace, EG, peso, sector, sexo, procedencia) con chips para quitarlos; pestañas Resumen, Población, Respiratorio, Infecciones, Nutrición, Morbilidad por EG y Pacientes. Cada tasa dice sobre cuántos bebés se calcula y separa caso, «fuera de riesgo» y «dato pendiente». La cohorte se descarga en CSV (sin nombres si el rol no exporta datos identificados).
- **Exportación:** Excel Maestro `.xlsx` con las 7 hojas de la maqueta (Metadatos, Base maestra, Cómo leer los valores, Diccionario, Resumen estadístico, Tasas de morbilidad, Errores y deuda de registro), CSV de la base maestra, CSV pseudonimizado, JSON completo y diccionario de datos. Vista previa de las hojas.
- **Importación:** solo Excel `.xlsx` con la plantilla oficial descargable. Validación de cada fila con el esquema; las actualizaciones exigen coincidencia de HC + sexo + fecha de nacimiento (barrera de 3 identificadores); bandeja de revisión con aprobación o rechazo por fila y confirmación del lote.

## Diseno tecnico

- Los agregados de cada pestaña viven en el motor (`src/clinical-engine/stats-tabs.ts`), contrastados con la maqueta. La pantalla los calcula en el servidor con los filtros de la URL.
- Exportaciones por rutas `GET` con permiso (`exportFull` para lo identificado, `exportPseudonymized` para lo demás) y auditoría con tipo, filtros y cantidad de registros.
- Seudónimo estable: HMAC-SHA256 del ID de la internación con un secreto del servidor (no reversible sin el secreto); la maqueta numeraba por posición.
- Importación en el servidor con ExcelJS; el lote y sus filas se guardan en la base hasta confirmarlo o descartarlo. Las altas pasan por el mismo servicio que el ingreso rápido.
- Diferencias deliberadas con la maqueta:
  - Importación solo `.xlsx` (docs/10 §9); sin PDF/Word ni CSV.
  - La maqueta completaba con valores por defecto lo que faltaba en la planilla (EG 37, 3.000 g): acá lo vacío queda vacío («Sin responder») y una fila sin los datos mínimos del ingreso rápido es un error.
  - Una actualización solo completa campos vacíos o muestra el cambio para que se apruebe; nunca pisa en silencio.

## Tasks

### TASK-001 — Motor: datos de cada pestaña de Estadísticas
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Funciones puras para Población, Respiratorio, Infecciones, Nutrición, Morbilidad por EG y Pacientes; contraste con la maqueta en los 30 pacientes ficticios y en varias combinaciones de filtros.
- **Evidence:** `src/clinical-engine/stats-tabs.ts` (`populationTab`, `respiratoryTab`, `infectionsTab`, `nutritionTab`, `byGaTab`, `patientRows`, `median`). `tests/contrast/stats-tabs.test.ts`: mismas cifras que la maqueta en 7 combinaciones de filtros (sin filtro, < 28 sem, < 1.500 g, egresados, internados, desde 01/09, femenino intramuros). Se agregó ExcelJS (aprobada en docs/05) para las tareas 3 y 4. `pnpm check` en verde: 376 tests.
- **Blocker:** none

### TASK-002 — Pantalla de Estadísticas
- **State:** DONE
- **Depends on:** TASK-001
- **Owner:** orchestrator
- **Acceptance:** `/estadisticas` con filtros en la URL, chips, pestañas y tricotomía visual; lista de pacientes que abre Hospitalización; CSV de la cohorte con auditoría (sin nombres para roles sin exportación identificada).
- **Evidence:** Página `/estadisticas` (servidor; filtros leídos y validados en `src/server/stats/query.ts`, cohorte en `cohort.ts`), barra de filtros con chips (`src/components/stats/stats-filters.tsx`), las 7 pestañas (`stats-views.tsx`, `patients-table.tsx`). `/api/estadisticas/cohorte`: CSV con BOM, escape de fórmulas y auditoría `export.cohort_csv`; sin exportación identificada sale con seudónimo HMAC y sin nombre. Tests: `src/server/stats/query.test.ts`, `src/server/exports/csv.test.ts`. Revisado en el navegador (capturas de las 7 pestañas). `pnpm check` en verde: 381 tests. El recorrido 6 en Playwright queda en TASK-005.
- **Blocker:** none

### TASK-003 — Exportación
- **State:** DONE
- **Depends on:** TASK-001
- **Owner:** orchestrator
- **Acceptance:** `/exportar` con vista previa de las 7 hojas y descargas: Excel Maestro `.xlsx`, CSV base maestra, CSV pseudonimizado, JSON y diccionario. Permisos por rol y auditoría de cada descarga; tests de integración que abren el `.xlsx`.
- **Evidence:** Motor: `src/clinical-engine/export-rows.ts` (`masterRow`, `debtRows`), contrastado con la maqueta en los 30 pacientes (`tests/contrast/export-rows.test.ts`). Servidor: `src/server/exports/` (`dataset.ts`, `excel.ts` con ExcelJS, `dictionary.ts` versionado `neosalud-dict-v2.0`, `pseudonym.ts`). `/api/exportar/[tipo]`: `excel`, `base-csv` y `json` exigen exportación identificada; `seudonimizado-csv`, `diccionario-csv` y `diccionario-json`, sin identificación; auditoría `export.<tipo>` con registros y si es identificada. Página `/exportar` con descargas por rol y vista previa de las 7 hojas. `tests/integration/exports.test.ts`: el `.xlsx` se vuelve a abrir con sus 7 hojas, la base y las tasas iguales a la maqueta; el CSV pseudonimizado sin nombre, código ni HC. Fenton 2025 figura «pendiente de datos oficiales» (bloqueado); se agregó la columna INTERGROWTH-21st. Las 6 descargas probadas contra el servidor. `pnpm check` en verde: 415 tests.
- **Blocker:** none

### TASK-004 — Importación de Excel
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** `/importar`: plantilla `.xlsx`, carga, validación con el esquema, barrera de 3 identificadores, bandeja con aprobación por fila, confirmación que crea o completa internaciones con auditoría. Tests de integración.
- **Evidence:** Tablas `import_batches` e `import_rows` (migración `importacion_excel`). `src/server/imports/`:
  - `columns.ts`: columnas de la maqueta más `fecha_ingreso`, `temp_ingreso` y `edad_materna`.
  - `workbook.ts`: lectura con ExcelJS (solo `.xlsx`, hasta 2 MB y 500 filas; encabezados sin importar mayúsculas ni tildes; fórmulas por su resultado) y plantilla oficial con hoja de instrucciones.
  - `analyze.ts`: validación con el esquema, fechas dd/mm/aaaa, coma decimal, HC repetida, barrera de 3 identificadores (un identificador vacío en la ficha no verifica), cambios «archivo contra valor actual».
  - `batch.ts`: lote en revisión; aprobación por fila; al confirmar, altas por el ingreso rápido y actualizaciones por `saveSection`, solo si la ficha sigue como al revisar. Descartar borra las filas leídas. Auditoría `import.batch_uploaded`, `import.batch_committed` e `import.batch_discarded`.
  - Pantalla `/importar` con pasos, carga, bandeja y lotes en revisión; `/api/importar/plantilla`.
  - Corrección de paso en `saveSection`: comparaba secciones con `JSON.stringify` y jsonb reordena las claves, así que cada guardado reescribía otras secciones y les subía la versión. Ahora compara sin depender del orden (test de regresión en `tests/integration/imports.test.ts`).
  - Tests: `src/server/imports/analyze.test.ts` y `tests/integration/imports.test.ts`.
  - `pnpm check` en verde: 427 tests. 30 e2e en verde contra `pnpm start`. Revisado en el navegador.
- **Blocker:** none

### TASK-005 — Recorridos 5 y 6
- **State:** DONE
- **Depends on:** TASK-002, TASK-003, TASK-004
- **Owner:** orchestrator
- **Acceptance:** Playwright: recorrido 5 (planilla con una alta, una actualización verificada y un bloqueo por 3 identificadores; aprobar y confirmar) y recorrido 6 (filtrar por período y peso, ver «fuera de riesgo» vs «dato pendiente», previsualizar y bajar el Excel Maestro). También contra `docker compose up`. Roadmap y guía local actualizados.
- **Evidence:**
  - `tests/e2e/recorrido5.spec.ts`: baja la plantilla, rechaza un `.csv` y sube una planilla igual al lote de ejemplo de la maqueta (alta nueva, actualización de NEO-2026-000004 verificada por los 3 identificadores, conflicto de sexo con NEO-2026-000002 bloqueado). Aprueba dos filas, confirma, abre el ingreso creado (lo vacío queda vacío) y comprueba la edad materna en la ficha actualizada. Se puede repetir: la HC nueva cambia en cada corrida.
  - `tests/e2e/recorrido6.spec.ts`: `jefatura` filtra por período (01/09/2026 a 22/11/2026) y peso < 1.500 g. Cada tasa de morbilidad coincide con el motor sobre los pacientes ficticios a la fecha de hoy, con «Dato pendiente» y «Fuera de riesgo» por separado (la DBP tiene los dos). Previsualiza la hoja de tasas y baja el Excel Maestro con sus 7 hojas.
  - Suite e2e completa: 31 en verde contra `pnpm start` y contra `docker compose up` (imágenes reconstruidas). En una de cinco corridas locales falló una vez el recorrido 4 y no se repitió.
  - `docs/roadmap.md` (etapa 6 ✅) y `docs/guia-instalacion-local.md` (etapas 0 a 6) actualizados.
  - `pnpm check` en verde.
- **Blocker:** none
