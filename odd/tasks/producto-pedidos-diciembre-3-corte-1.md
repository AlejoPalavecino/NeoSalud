# Feature: Producto · Pedidos del médico, tercera tanda (corte 1)

- **Spec:** docs/13-pedidos-medico-diciembre-3.md
- **Design:** #diseno-tecnico
- **Approval:** approved (16/12/2026, «Pasá el corte 1 a la aplicación real»)

Pone el producto al día con el corte 1 de la maqueta (`odd/tasks/maqueta-pedidos-diciembre-3.md`, TASK-001).

## Diseno tecnico

- Rama `claude/peaceful-dirac-568u4j`, sobre el commit de la maqueta. Sin merge a `main`.
- **EG corregida (PED-31):** `correctedGa`, `fmtCorrectedGa` y `correctedGaFact` en `src/clinical-engine/unit.ts`, puras y con tests (`unit.test.ts`). Se muestran en `PatientStrip` (vía `patientHeader`) y en la cabecera de `/hospitalizacion`.
- **Cabecera de Hospitalización (PED-31):** usa los mismos `CareLevelDialog` e `IsolationDialog` de la ficha, con los mismos permisos (`editClinical`, internado). Las acciones revalidan también `/hospitalizacion`.
- **Método de EG (PED-22, D24):** `Field.legacy` (pares valor/rótulo). `allowedValues` acepta esos valores, para que lo ya guardado siga validando; el selector los muestra solo si son el valor cargado. `saveSection` rechaza con `ClinicalRuleError` un valor discontinuado distinto del que ya estaba. Los datos son JSONB, así que no hace falta migración de base: los «< 20 sem» guardados quedan como opción anterior.
- **Suplementos (PED-25):** `vitAcdDay`, `phosphateDay` y `calciumDay` en `h-suppl`; `supplementsLine` en `src/clinical-engine/drafts.ts`, para la epicrisis y el resumen. Las columnas de exportación salen del esquema.
- **Fecha de corte (PED-32):** el producto ya usaba `todayAR()`; solo se agrega el e2e.
- Cohorte demo regenerada con `scripts/export-demo-cohort.ts`. El aviso de `hydroSurgery` ya existía antes.

## Tasks

### TASK-001 — Producto al día con el corte 1 de la maqueta
- **State:** DONE
- **Depends on:** maqueta-pedidos-diciembre-3 TASK-001
- **Owner:** orchestrator
- **Acceptance:** `tests/contrast` en verde. Unit, integración, tipos, lint, dependency-cruiser, formato y build en verde. Migraciones y seed aplican. E2E de la cabecera y del corte en verde.
- **Evidence:** Local, 16/12/2026, con PostgreSQL 16 local y las variables del CI.
  - `pnpm check`: depcruise sin violaciones, `tsc` sin errores, vitest 48 archivos y 609 tests (contraste incluido; antes de portar: 62 rojos), Prettier OK.
  - Tests nuevos:
    - `src/clinical-engine/unit.test.ts`: 9 casos de EG corregida (29+6, día 0, cambio de semana, «≈», sin datos, egresado, ≥ 44 sem).
    - `drafts.test.ts`: línea de suplementos.
    - `tests/integration/census.test.ts`: la opción discontinuada no se elige, se conserva si ya estaba y se puede cambiar por una vigente.
  - `pnpm build` OK. `prisma migrate deploy` y `pnpm db:seed` sobre base vacía: 30 internaciones.
  - `pnpm e2e`: 35/37 en verde, incluidos los dos recorridos nuevos:
    - `hospitalizacion.spec.ts`: la cabecera muestra la EG corregida y abre los diálogos de nivel y aislamiento.
    - `documentos.spec.ts`: el corte de ayer actualiza la vista previa y el enlace de descarga.
  - Los 2 rojos de e2e (`ingreso.spec.ts:80`, `recorrido4.spec.ts:107`) piden el PDF a Gotenberg, que no corre en este entorno (sin Docker): responden 503. En CI hay Gotenberg.
  - CI (run 49816115890, commit 030e1f9, 16/12/2026) en verde: lint, tipos, tests con PostgreSQL, formato, build, migraciones y seed, y todos los recorridos e2e, incluidos los dos con PDF (con Gotenberg).
- **Blocker:** none
