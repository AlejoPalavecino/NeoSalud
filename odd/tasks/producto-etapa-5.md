# Feature: Producto · Etapa 5 (egreso y epicrisis)

- **Spec:** #especificacion
- **Design:** #diseno-tecnico
- **Approval:** approved (el usuario pidió seguir con la etapa 5, 02/12/2026)

## Especificacion

El egreso, igual a la maqueta (`maqueta/app.js`: `viewEpicrisis`, `epicrisisMissingItems`, validación de la epicrisis):

- Paso 3 del paciente: secciones de egreso del esquema (condición, fallecimiento, pesquisas, vacunas, indicaciones) con ramas y guardado automático.
- Epicrisis generada sin IA desde la ficha y las cronologías, editable, con aviso de desfasaje y regeneración que conserva lo completado a mano.
- Antes de firmar: fecha y condición de egreso, sin espacios `_____`, sin desfasaje. Las variables núcleo sin responder se listan con enlace al campo (no impiden firmar).
- Firma con contraseña y código del teléfono: cierra la internación (Egresado o Fallecido, fecha de egreso, libera la cuna). Enmienda con motivo, historial de versiones y PDF.

## Diseno tecnico

- Mismo servicio de documentos que el ingreso (`src/server/clinical/documents.ts`), generalizado por tipo.
- Diferencia deliberada con la maqueta: la epicrisis de un internado se calcula a la fecha de egreso cargada (la maqueta usaba la fecha del día hasta firmar), para que los días de internación y de soporte del documento sean los del egreso.
- La fecha de egreso no puede ser futura ni anterior al nacimiento o al ingreso.
- Componente de borrador y firma común a Ingreso y Egreso.

## Tasks

### TASK-001 — Servicio de epicrisis y cierre de la internación
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Generar y regenerar la epicrisis (conservando lo completado), bloqueos de firma como la maqueta más la validación de la fecha, firma con 2FA que pasa a Egresado o Fallecido, fija la fecha de egreso y cierra el sector; enmienda; auditoría; tests de integración.
- **Evidence:** `documents.ts` generalizado por tipo (`generateDocument`, `signBlockers`, `validateDocument`, `currentSnapshot`; el ingreso conserva sus funciones como envoltorios). `tests/integration/epicrisis.test.ts`: recorrido completo (bloqueos → fecha futura y anterior al ingreso → desfasaje → regenerar → completar espacios → código erróneo rechazado → firma → Egresado, fecha de egreso, sector cerrado → no se regenera firmada → enmienda) y caso Fallecido. `pnpm check` en verde: 26 archivos, 337 tests.
- **Blocker:** none

### TASK-002 — Pantalla de Egreso
- **State:** DONE
- **Depends on:** TASK-001
- **Owner:** orchestrator
- **Acceptance:** `/pacientes/[code]/egreso` con las secciones de egreso, lo que falta para firmar, las variables sin responder con enlace al campo, el borrador con desfasaje, la firma, la enmienda, el historial y el PDF (mismo componente que el ingreso).
- **Evidence:** `DischargeForm` (`src/components/discharge/`) con las 5 secciones de egreso y guardado automático; `DraftPanel` pasó a `src/components/record/` y sirve a los dos documentos por `kind` (textos de la maqueta; el perfil de indicaciones solo en el ingreso); acciones comunes en `pacientes/[code]/document-actions.ts`. El motor suma `epicrisisAsOf`, `currentSnapshot`, `epicrisisMissingItems` y `epicrisisUnanswered`: `tests/contrast/epicrisis-checks.test.ts` las contrasta con la maqueta en los 30 pacientes. El resumen de internación usa el estado real de la epicrisis firmada. `pnpm check` en verde: 27 archivos, 368 tests.
- **Blocker:** none

### TASK-003 — Recorrido 4 y contraste
- **State:** DONE
- **Depends on:** TASK-002
- **Owner:** orchestrator
- **Acceptance:** Playwright, recorrido 4 de docs/02: generar la epicrisis del prematuro extremo con el mismo texto que la maqueta, editarla a mano, previsualizar el PDF; y un egreso completo de un internado (firma → Egresado, cuna libre, enmienda). También contra `docker compose up`.
- **Evidence:** `tests/e2e/recorrido4.spec.ts`: (1) prematura extrema de la cohorte (24+2, 640 g): enmienda → regenerar con el mismo texto que la maqueta (con los valores heredados pasados a las opciones actuales, como en la exportación de la cohorte) → edición a mano guardada → PDF → nueva firma; (2) ingreso rápido con sector → faltantes → fecha y condición → generar → completar espacios → firma → Egresado, cuna libre en Inicio → enmienda → nueva firma. Repetible sobre la misma base. Suite completa: 29 recorridos en verde contra `pnpm start` y contra `docker compose up` (imágenes reconstruidas). Roadmap y guía local actualizados.
- **Blocker:** none
