# Feature: Producto · Tablero, Recepciones y hoja de indicaciones editable

- **Spec:** docs/17-hoja-editable-y-tablero.md
- **Design:** #diseno-tecnico
- **Approval:** pedido directo de la conversación del 30/12/2026 («Primero lo implementamos en la maqueta, luego pasamos a la aplicación real»)

## Diseno tecnico

- Rama `claude/zealous-gates-bhogvy`. Sin merge a `main`.
- **Motor:** `src/clinical-engine/indicators.ts`, puro, portado de `maqueta/indicators.js` y comparado con ella en cada período y filtro.
- **Migración `20261231120000_tablero_y_recepciones`:** origen y cantidad de fotos, estado a los 28 días y fecha de defunción en `receptions`; tabla `bed_periods`. Solo agrega.
- **Camas operativas:** un renglón por fecha de vigencia. El dato anterior queda como vigente desde siempre: la ocupación pasada no cambia al cargar un número nuevo.
- **Fotos:** no salen del navegador. El servidor recibe solo el origen y cuántas fueron.
- **Tablero:** permiso `viewStats`. No muestra datos identificatorios; los filtros van en la dirección.
- **Hoja de indicaciones:** `src/clinical-engine/indication-sheet.ts` e `indication-grid.ts`, puros y comparados con la maqueta en los 30 pacientes. La pantalla, el PDF y el Word salen de la misma grilla.
- **Migración `20261231150000_hoja_de_indicaciones`:** tabla `indication_sheets`, una fila por internación. «Volver a traer del ingreso» deja los renglones en null, no borra la fila: la versión no se reinicia.
- **Reemplaza** la hoja provisoria (docs/12 PED-21, D23).
- **No incluye** PED-33 a 58, 61 y 63, ni el Excel de la hoja (docs/17 §6).

## Tasks

### TASK-001 — Datos nuevos y códigos CIE-10 después del diagnóstico (PED-60, 62, 67, 68)
- **State:** DONE
- **Depends on:** maqueta-hoja-editable-y-tablero TASK-001
- **Owner:** orchestrator
- **Acceptance:** 193 campos; `tests/contrast` en verde contra la maqueta.
- **Evidence:** Vitest completo con PostgreSQL 16 local, 31/12/2026: 685 pruebas en verde (unitarias, contraste e integración). Lint, dependency-cruiser, tipos y formato sin errores. `prisma/demo-cohort.json` regenerado con `scripts/export-demo-cohort.ts`.
- **Blocker:** none

### TASK-002 — Tablero, camas por fecha, estado a los 28 días y fotos (PED-64, 65, 66)
- **State:** DONE
- **Depends on:** TASK-001
- **Owner:** orchestrator
- **Acceptance:** mismos números que la maqueta desde el motor y desde la base; permisos y auditoría en el servidor; pantallas sin desborde a 1440 y 390 px.
- **Evidence:** 31/12/2026: `indicators.test.ts`, `dashboard-query.test.ts`, contraste de indicadores e integración de recepciones, configuración y cohorte (164 recepciones, Tablero desde la base igual a la maqueta) en verde. `pnpm build` OK. `pnpm e2e`: 40/42, incluido `tablero.spec.ts`; los 2 rojos (`ingreso.spec.ts:80`, `recorrido4.spec.ts:109`) piden el PDF a Gotenberg, que no corre en este entorno (503). En CI sí corre. Pantallas revisadas a 1440 y 390 px, consola sin errores.
- **Blocker:** none

### TASK-003 — Hoja de indicaciones editable (PED-59)
- **State:** DONE
- **Depends on:** TASK-002
- **Owner:** orchestrator
- **Acceptance:** docs/17 §3 PED-59 y §4. La hoja se edita en la pantalla, se guarda con versión y auditoría sin tocar el ingreso, y el PDF y el Word salen con lo editado.
- **Evidence:** 31/12/2026: contraste con la maqueta en los 30 pacientes, integración (`indication-sheet.test.ts`: versión, dos guardados a la vez, ingreso cambiado, egresado, auditoría) y `hoja-indicaciones.spec.ts` en verde. Unitarias 568/568, integración 121/121, `pnpm build` OK. PDF medido con Chromium: una A4 apaisada en los 30 pacientes; con 12 medicaciones más pasa a dos hojas. Pantalla revisada a 1440 y 390 px. `pnpm e2e` 43/45: los 2 rojos (`ingreso.spec.ts:80`, `recorrido4.spec.ts:109`) piden el PDF a Gotenberg, que no corre en este entorno (503). **Falta** ver la hoja salir por Gotenberg.
- **Blocker:** none

### TASK-004 — El guardado automático no pisa lo escrito en otra sección
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** escribir en una sección de la ficha y enseguida en otra conserva los dos datos.
- **Evidence:** falla encontrada el 31/12/2026 al correr los recorridos: la respuesta de la primera sección traía la ficha entera y borraba, sin aviso, lo escrito en la segunda antes de guardarse. `guardado-fichas.spec.ts` la reproduce (en rojo antes del arreglo, en verde después). También se descarta una respuesta vieja que llega tarde. Arreglo en `use-record-state.tsx`.
- **Blocker:** none
