# Feature: Producto · Pedidos del médico, tercera tanda (corte 3)

- **Spec:** docs/13-pedidos-medico-diciembre-3.md
- **Design:** #diseno-tecnico
- **Approval:** approved (22/12/2026, «Pasarlo a la aplicación»)

Pone el producto al día con el corte 3 de la maqueta (`odd/tasks/maqueta-pedidos-diciembre-3.md`, TASK-003): neurología, PED-26 a PED-30. D28 y D30 siguen a confirmar con el médico.

## Diseno tecnico

- Rama `claude/funny-johnson-yfigpt`, sobre el commit de la maqueta. Sin merge a `main`.
- **Esquema:** 13 campos nuevos en `h-neuro` y `h-neuroimg` (188 en total). `Field.formerLabel` guarda el nombre anterior («Hidrocefalia») para el diccionario; la clave no cambia.
- **EEG (PED-27):** tipos y resultado en la cronología `neuroimg`. `timelineContext` cuenta solo ecografía, RMN y TAC, y es la única regla que usan la pantalla, el motor y el servidor (`neuroStudies` en `record.ts`).
- **Frases (PED-30):** `src/clinical-engine/neuro.ts`, puro, con sus tests.
- **Migración `20261222120000_neurologia_corte_3`:** `neuro.hydroSurgery` pasa de texto a lista; «Sin cirugía» es «Sin dispositivo». Es repetible y no toca documentos.
- **Documentos anteriores:** la foto de un documento firmado no se reescribe. `computeDraftDiff` interpreta «Sin cirugía», y el resultado del EEG entra en la foto solo en los EEG; así un documento previo no queda desfasado por el formato.
- **Límite conocido:** como en los cortes anteriores, un borrador generado antes de este corte no avisa desfasaje si después se cargan solo las preguntas nuevas (no están en su foto). Al regenerarlo, entran.
- **De paso:** las cronologías sin totales (neuroimagen, diagnósticos) mostraban una franja verde vacía; ya no.

## Tasks

### TASK-001 — Producto al día con el corte 3 de la maqueta
- **State:** DONE
- **Depends on:** maqueta-pedidos-diciembre-3 TASK-003
- **Owner:** orchestrator
- **Acceptance:** `tests/contrast` en verde. Unit, integración, tipos, lint, dependency-cruiser, formato y build en verde. Migración probada sobre datos anteriores. E2E del corte en verde.
- **Evidence:** Local, 22/12/2026, con PostgreSQL 16 local.
  - Lint, dependency-cruiser, tipos y formato sin errores. Vitest: 538 unitarios (contraste incluido; antes de portar, 68 rojos) y 94 de integración. El contraste de poda de ramas pasó a tener 20 s de límite: compara miles de casos y, con la máquina cargada, superaba los 5 s por defecto.
  - Tests nuevos: `neuro.test.ts` (frases, sin responder, podas, crisis eléctricas, desfasaje), `migration-neuro.test.ts` (conserva lo cargado, no inventa, repetible) y `events.test.ts` (un EEG no sostiene la dilatación ventricular).
  - `pnpm build` OK. `prisma migrate deploy` sobre la base con la cohorte anterior y sobre base vacía; `pnpm db:seed`: 30 internaciones.
  - `pnpm e2e` con base limpia: 37/39, incluido el recorrido nuevo de neurología en `hospitalizacion.spec.ts`. Los 2 rojos (`ingreso.spec.ts:80`, `recorrido4.spec.ts:105`) piden el PDF a Gotenberg, que no corre en este entorno: 503. En CI hay Gotenberg.
  - Pantalla revisada con la cohorte ficticia a 1440 y 390 px: sin desborde y consola sin errores.
- **Blocker:** none
