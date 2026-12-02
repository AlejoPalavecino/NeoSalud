# Feature: Producto · Etapa 4 (hospitalización)

- **Spec:** #especificacion
- **Design:** #diseno-tecnico
- **Approval:** approved (el usuario pidió seguir con la etapa 4, 02/12/2026)

## Especificacion

La internación, igual a la maqueta (`maqueta/app.js`: `viewHE`, `heTabHtml`, `heSummaryHtml`, `timelineHtml`, `renderTimelineEditor`, `seriesHtml`):

- «Hospitalización y epicrisis»: lista de pacientes (internados, egresados, todos; buscador; preguntas sin responder) y el paciente elegido.
- Pestañas por sistema (Respiratorio, Cardiovascular, Infeccioso, Nutrición y crecimiento, Prematurez, Neurológico, Hematología, Accesos vasculares, Procedimientos) con su avance, «no aplica» según el paciente, y un Resumen con tarjetas y alertas.
- En cada pestaña, las preguntas del sistema y sus cronologías: tabla, resumen calculado, cobertura (incompleta / completa al corte), avisos con «Ir al registro» y editor para agregar, editar y eliminar.
- Tablas seriadas: evaluación nutricional (con velocidades de crecimiento calculadas) y exámenes quincenales del prematuro (ventana ± 4 días).

## Diseno tecnico

- Cronologías en `clinical_events` (ADR-004): cada registro validado con `recordSchema`, podado con `pruneRecord`, con versión y auditado. El motor normaliza (día de vida, vía) y resume.
- Tablas seriadas en la sección `_series` de `record_sections`.
- El estado de la ficha (valores, guardado automático por sección, conflictos, descartes) pasa a un componente común que usan Ingreso e Internación.

## Tasks

### TASK-001 — Servicio de cronologías y tablas seriadas
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Crear, editar y eliminar registros de las 7 cronologías con validación (obligatorios, opciones, rangos), poda de campos que dejaron de corresponder, versión (conflicto) y auditoría; guardar controles de las tablas seriadas validados; tests de integración.
- **Evidence:** `src/server/clinical/events.ts` (`saveEvent`, `deleteEvent`, `saveSeriesRow`); `tests/integration/events.test.ts` (3 tests: alta/edición/eliminación con versión y auditoría, poda de PEEP al pasar a cánula y del motivo sin fecha de retiro, obligatorios, opciones, retiro anterior a la colocación, filas seriadas con conflicto de versión y fila inexistente). Cohorte ficticia reexportada con `prepareLikeApp` (30 pacientes, 177 registros de cronologías, 17 con tablas seriadas). `pnpm check` en verde: 244 tests.
- **Blocker:** none

### TASK-002 — Pestañas por sistema con sus preguntas
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Pestañas con avance (pendientes, ✓, «no aplica», «al alta») como la maqueta; preguntas por sistema con ramas y guardado automático (mismo componente que Ingreso); secciones de prematuros y DBP solo cuando aplican; cronologías que aparecen cuando su pregunta habilitante es «Sí».
- **Evidence:** estado de la ficha extraído a `src/components/record/use-record-state.tsx` (lo usan `AdmissionForm` y `HospitalizationView`); guardado por sección movido a `pacientes/[code]/record-actions.ts`. Pestañas y registros habilitados en `HOSPITALIZATION_TABS`/`shownPanels` (`src/clinical-engine/unit.ts`); resumen por sistema en `src/clinical-engine/summary.ts`. Contraste `tests/contrast/hospitalization-tabs.test.ts`: aplica, avance, registros visibles, datos de cada tarjeta y alertas iguales a la maqueta en los 30 pacientes ficticios. E2E `tests/e2e/internacion.spec.ts` (no aplica en término, contador que baja al responder, transfusiones habilitadas con «Sí», guardado y recarga). `pnpm check` en verde (274 tests) y los 23 e2e en verde.
- **Blocker:** none

### TASK-003 — Cronologías en pantalla
- **State:** DONE
- **Depends on:** TASK-001, TASK-002
- **Owner:** orchestrator
- **Acceptance:** Tabla con las columnas de la maqueta, resumen calculado (soporte actual, días por modalidad, FiO₂, O₂ 28 d y 36 s, DBP; parenteral e hitos; días-catéter; peor ROP; episodios), cobertura con aviso de deuda de registro, avisos con «Ir al registro», editor con campos condicionales y obligatorios, eliminación con confirmación.
- **Evidence:** columnas, orden y franja calculada en `src/clinical-engine/timeline-view.ts`; pantalla en `src/components/hospitalization/timeline-panel.tsx`; acciones en `pacientes/[code]/internacion/actions.ts`. Contraste `tests/contrast/timeline-view.test.ts`: encabezados, cada celda de cada registro, orden y franja iguales a la maqueta en los 30 pacientes. Diferencia deliberada y documentada en el test: con la cronología incompleta, «Fortificación» y «Sepsis tardía» muestran «Sin registro» en vez de un «No» deducido. E2E `tests/e2e/internacion.spec.ts` (alta sin modalidad → aviso → «Ir al cambio» → CPAP con PEEP y sin flujo → franja recalculada → cobertura completa persistida → catéter con retiro anterior rechazado → eliminación con confirmación). `pnpm check` en verde (304 tests) y 24 e2e en verde.
- **Blocker:** none

### TASK-004 — Tablas seriadas
- **State:** DONE
- **Depends on:** TASK-001, TASK-002
- **Owner:** orchestrator
- **Acceptance:** Evaluación nutricional (7 d, 14 d, 28 d, 36 sem, alta) con velocidades calculadas iguales a la maqueta; exámenes quincenales (días 15 a 120) con aviso fuera de ventana ± 4 días.
- **Evidence:** definiciones, filas, ventana y `growthVelocities` en `src/clinical-engine/series.ts` (el servidor usa las mismas definiciones); pantalla en `src/components/hospitalization/series-panel.tsx` (guardado por fila al salir de la celda, en serie y con versión de `_series`); acción `saveSeriesAction`. La cohorte ficticia ahora siembra sus tablas seriadas (`prisma/seed-cohort.ts`, 15 internaciones). Contraste `tests/contrast/series.test.ts`: filas, día y fecha esperados, filas futuras, aviso de ventana y velocidades iguales a la maqueta en los 30 pacientes, más un caso fuera de ventana. E2E `tests/e2e/internacion.spec.ts` (−7,3 g/kg/día y −50 g/semana calculados; día 22 fuera de ventana; persistencia al recargar). `pnpm check` en verde (335 tests) y 25 e2e en verde.
- **Blocker:** none

### TASK-005 — Hospitalización: lista y resumen
- **State:** DONE
- **Depends on:** TASK-002
- **Owner:** orchestrator
- **Acceptance:** `/hospitalizacion` con la lista de la maqueta y el paciente elegido; Resumen con una tarjeta por sistema (estado y datos clave) y alertas que llevan a la pestaña.
- **Evidence:** `src/app/(app)/hospitalizacion/page.tsx` y `src/components/hospitalization/hospitalization-list.tsx` (internados / egresados / todos con contador, buscador sin tildes, «N sin responder» por paciente con `hospitalizationPending`, un egresado elegido abre con «Todos»); el paciente elegido usa la misma vista por pestañas que `/pacientes/[code]/internacion`. Resumen (`src/clinical-engine/summary.ts`) contrastado con la maqueta en TASK-002. Los guardados revalidan la lista. E2E `tests/e2e/hospitalizacion.spec.ts`. `pnpm check` en verde (335 tests) y 26 e2e en verde.
- **Blocker:** none

### TASK-006 — Recorrido 3 y contraste
- **State:** DONE
- **Depends on:** TASK-003, TASK-004, TASK-005
- **Owner:** orchestrator
- **Acceptance:** Playwright, recorrido 3 de docs/02: prematuro extremo de la cohorte → cronología respiratoria con DBP calculada igual a la maqueta → agregar un cambio y ver los totales recalculados → nutricional, catéteres, IAAS y ROP → marcar cobertura; también contra `docker compose up`.
- **Evidence:** `tests/e2e/recorrido3.spec.ts`: la prematura extrema de la cohorte (24+2, 640 g) desde «Hospitalización y epicrisis» → franja respiratoria (oxígeno, VMC, VAFO, O₂ al día 28 y a las 36 semanas, DBP Jensen y Bancalari) igual a la maqueta cargada en el test → cambio a aire ambiente agregado y totales recalculados iguales a la maqueta → cobertura incompleta y DBP pendiente igual a la maqueta → vuelta a completa → eliminación del cambio y totales restaurados → nutricional con sus 3 vías, días-catéter, episodios de IAAS y peor ROP iguales a la maqueta. `playwright.config.ts` acepta `E2E_PORT` para correr contra otra app. 27 recorridos en verde contra `pnpm start` y contra `docker compose up` desde cero (`docker compose down -v`, imágenes reconstruidas, migración y seed por el contenedor `migrate`). Roadmap y guía local actualizados.
- **Blocker:** none
