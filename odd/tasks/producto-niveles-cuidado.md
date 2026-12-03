# Feature: Producto · Niveles de cuidado y aislamiento transversal

- **Spec:** #especificacion
- **Design:** #diseno-tecnico
- **Approval:** approved

Pedido del médico del 03/12/2026; el usuario aprobó cunas por nivel 6/8/8/6 provisorias, aislamiento con tipo, motivo y fecha, e historial de cambios de nivel con fecha y motivo.

## Especificacion

Igual a la maqueta (commit 745b975, `maqueta/data.js`, `cohort.js`, `app.js`):

- Los pacientes se clasifican por **nivel de cuidados**: UCI, UTI 1 (alto requerimiento), UTI 2 (bajo requerimiento) y Cuidados especiales. Cunas provisorias «a confirmar».
- El **aislamiento** deja de ser un sector: es una condición del paciente (tipo, motivo o germen, fecha) en cualquier nivel.
- **Cambio de nivel** con fecha y motivo obligatorio; el recorrido muestra cada pase como escalada o descenso y queda en auditoría.
- Estadísticas: internados y días por nivel, cambios y escaladas, aislamiento por tipo; filtros de nivel y de aislamiento.
- Borrador de ingreso: «Ingreso a nivel de cuidados <nombre>» en maqueta y producto a la vez.

## Diseno tecnico

- Se conservan las tablas: `sectors` guarda los niveles (suma `rank` y `description`) y `sector_stays` es el recorrido por niveles (un período por nivel; el nivel anterior es el período previo). No se duplica el historial en otra tabla.
- Aislamiento en `admissions` (`isolationActive`, `isolationType`, `isolationReason`, `isolationSince`).
- Migración `20261203150000_niveles_cuidado`: UCIN→UCI, Intermedios→UTI2, Pre-alta→CE; quien estaba en Aislamiento queda con aislamiento activo (tipo sin dato) en el nivel del período anterior o por EG (< 32 UCI, < 35 UTI1, resto UTI2); períodos de Aislamiento pegados a uno del mismo nivel se fusionan.
- Motor puro `src/clinical-engine/care-levels.ts`; servicio `changeCareLevel` / `setIsolation` en `census.ts`; Server Actions con `requirePermission("editClinical")`.

## Tasks

### TASK-001 — Modelo y migración con datos preexistentes
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** La migración convierte una base con los cuatro sectores viejos sin perder períodos y deja el aislamiento activo donde correspondía; el esquema no tiene deriva.
- **Evidence:** `tests/integration/migration-care-levels.test.ts` (5 casos sobre base propia con las migraciones previas). `prisma migrate diff --from-config-datasource --to-schema` → migración vacía. Commit ef63352.
- **Blocker:** none

### TASK-002 — Motor, servicio, acciones y diálogos
- **State:** DONE
- **Depends on:** TASK-001
- **Owner:** orchestrator
- **Acceptance:** Cambio de nivel con fecha y motivo obligatorio, escalada/descenso y auditoría; aislamiento indicado y suspendido con auditoría; un rol sin `editClinical` no puede hacer ninguno de los dos; contraste de borradores verde con la frase nueva.
- **Evidence:** `tests/integration/care-levels.test.ts` (4 casos, incluido Dirección rechazada por la Server Action real con sesión simulada), `src/clinical-engine/care-levels.test.ts`, contraste `tests/contrast/drafts.test.ts`. Commits d043d53, b5b2849.
- **Blocker:** none

### TASK-003 — Cohorte demo, mapa, resumen, configuración, importación y estadísticas
- **State:** DONE
- **Depends on:** TASK-002
- **Owner:** orchestrator
- **Acceptance:** La cohorte en la base tiene el mismo nivel, recorrido y aislamiento que la maqueta; las pantallas muestran niveles y aislamiento; estadísticas iguales a la maqueta con los filtros nuevos.
- **Evidence:** `tests/integration/cohort.test.ts`, `tests/contrast/stats-tabs.test.ts` y `statistics.test.ts` con filtros de aislamiento, `src/server/stats/query.test.ts`, `src/server/imports/analyze.test.ts`. E2E `tests/e2e/censo.spec.ts` 6/6 con Chrome local. Commits ede6511, b47a042, a5e8519, 4bddb25.
- **Blocker:** none

### TASK-004 — Confirmar con el médico
- **State:** BLOCKED
- **Depends on:** TASK-003
- **Owner:** usuario
- **Acceptance:** Cunas reales de cada nivel, criterios de escalada y descenso, y tipos de aislamiento del servicio.
- **Evidence:** —
- **Blocker:** Respuesta del servicio de Neonatología.
