# Feature: Producto · Pedidos del médico, segunda tanda (corte 3, MEC-B)

- **Spec:** docs/12-pedidos-medico-diciembre-2.md
- **Design:** #diseno-tecnico
- **Approval:** approved

Pedido del 10/12/2026: «Sí, arrancá» (PR de producto del corte 3, apilado sobre la maqueta). Pone el producto al día con la maqueta del corte 3 (PR #12): metabólico (PED-16), neuroimagen (PED-14) y evaluación cardiovascular (PED-11) como cronologías de eventos, con D14–D22.

## Diseno tecnico

- Rama `claude/producto-pedidos-diciembre-2-corte-3`, sacada de `claude/maqueta-pedidos-diciembre-2-corte-3` (125d78b). El PR va contra esa rama. Sin merge a `main`.
- **Esquema:** tres cronologías nuevas en `clinical_events` (`metab`, `cardio`, `neuroimg`) y el quinto sistema de diagnósticos `dxMetab` (D21). Salen de las secciones `hypoglycemia`, `cardio.echo/dap/dapMed/dapInvasive` y `neuro.usDone/cranialUs/mriDone/mri`: son 9 campos menos (181 → 172). La cardiopatía congénita sigue siendo una pregunta (D16).
- **Hidrocefalia (D20):** la condición nueva `{ context: "neuroImaging" }` vale cuando hay al menos un estudio. `timelineContext(rec.timelines)` la pasa a cada visibilidad del motor y de la ficha. El servidor cuenta los estudios dentro de la transacción al guardar una sección. Al guardar o borrar un estudio poda la rama y lo audita (`record.branch_discarded`). La ficha toma las secciones que el servidor cambió cuando llegan con versión mayor.
- **Eventos migrados (D15, D22):** marca `migrated: "Sí"` en el JSON del evento. El servidor la toma del registro guardado, nunca del formulario, y la conserva al editar. Con la marca, la fecha (`legacyOptional`) no es obligatoria. Los eventos sin fecha piden completarla y ordenan al final.
- **Respuestas anteriores (D14):** «No», «Desconocido» y similares quedan en la sección `_prior` (`ClinicalRecord.prior`). Ninguna pantalla la edita y el guardado de secciones no la toca. Alimenta solo la derivada correspondiente, la nota sobre la cronología y la epicrisis («registro anterior»).
- **Motor:** `src/clinical-engine/event-systems.ts` (deriveMetabolic, deriveCardio, deriveNeuroImaging) cubre:
  - epicrisis (puntos 5, 8 y 9);
  - tarjetas del resumen;
  - HIV y DAP en Estadísticas;
  - 20 columnas de exportación;
  - snapshot por contenido. Una clave ausente en el borrador viejo no cuenta como desfasaje.
- **Opciones heredadas:** «Otro» (droga del ductus) y «Desconocido», «No aplica» y «No consignado» (ductus) se leen y se conservan, pero no se ofrecen en eventos nuevos (filtro `legacy` en el select).
- **Migración de datos** `20261210130000_cronologias_mec_b`: SQL, sin asiento de auditoría (la cadena con hash la calcula la app). Es la revisión de D22, aprobada por el usuario el 10/12/2026 («Sí, aprobar D22»; docs/12).

## Tasks

### TASK-001 — Cronologías MEC-B en el producto: esquema, motor, servidor y pantallas
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Para los 30 pacientes ficticios, el contraste con la maqueta del corte 3 da lo mismo en:
  - cronologías (normalización y avisos);
  - poda de ramas, incluida la hidrocefalia sin estudios;
  - pestañas y resumen;
  - epicrisis, Estadísticas y exportación.

  Además:
  - un evento migrado sin fecha se edita dos veces sin pedir la fecha y conserva la marca; uno nuevo la pide;
  - borrar el último estudio descarta y audita la hidrocefalia;
  - las respuestas anteriores no se pierden y no se convierten en «No».
- **Evidence:** Local, 10/12/2026.
  - Antes de los cambios, el contraste contra la maqueta del corte 3 daba 92 rojos de 280.
  - Después, `npx vitest run --exclude "tests/integration/**"` → 440/440 (28 archivos), con 11 nuevos en `src/clinical-engine/event-systems.test.ts`.
  - `pnpm typecheck`, eslint, depcruise, prettier y `pnpm build` en verde.
  - Cohorte demo regenerada: 19 eventos cardio, 33 neuroimg y 26 metab, sin claves viejas.
  - CI del PR #13 (run 48586319669): vitest con Postgres 525/525 (45 archivos), incluidos los dos casos nuevos de `tests/integration/events.test.ts`. Playwright 33/35: los dos rojos contaban 10 tarjetas de pestañas; ahora son 11 por Metabólico. Corregido en `tests/e2e/{hospitalizacion,internacion}.spec.ts`, que además verifica los paneles de Metabólico. CI del commit c43df09 (runs 48605429772 y 48605418228, 10/12/2026): en verde, vitest con Postgres y Playwright.
- **Blocker:** none

### TASK-002 — Migración de las preguntas viejas a eventos
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Sobre una base con fichas en el formato anterior:
  - «Sí» crea un evento sin fecha, marcado como migrado, con lo cargado. La droga «No» pasa a «Ninguno» y no se inventa el n.º de ciclo.
  - Otra respuesta queda tal cual en `_prior` y no crea eventos.
  - Sin respuesta no se crea nada.
  - Las claves viejas salen de sus secciones y el resto queda.
- **Evidence:** `tests/integration/migration-mec-b.test.ts` (5 casos: Sí, No, Desconocido, No consignado, vacío y droga «No»). CI del PR #13 (run 48586319669, 10/12/2026): en verde dentro de vitest con Postgres 525/525; `prisma migrate deploy` y seed OK.
- **Blocker:** none
