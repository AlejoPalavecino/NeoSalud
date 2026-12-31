# Feature: Maqueta · Epicrisis concisa e indicaciones al alta (29/12/2026)

- **Spec:** docs/16-epicrisis-concisa-e-indicaciones-al-alta.md
- **Design:** #diseno-tecnico
- **Approval:** pedido directo de la conversación del 29/12/2026: revisar los mensajes del médico y aplicarlos primero en la maqueta

## Diseno tecnico

- La epicrisis concisa es una función aparte del motor (`conciseEpicrisis`). El armado completo queda para el resumen de internación y, con `{ complete: true }`, para el contraste con el producto.
- El ingreso firmado se copia línea por línea; `dropUnanswered` quita solo las marcas de «sin dato» que escribe la aplicación.
- La epicrisis y la hoja de alta comparten las mismas líneas (`dischargeInstructions`). Con la epicrisis firmada, la hoja copia el texto firmado.

## Tasks

### TASK-001 — Datos ficticios que no se contradigan
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** quien se internó por ictericia tiene hiperbilirrubinemia; ningún hito con día posterior a la internación.
- **Evidence:** había 3 pacientes con P59.9 y «Hiperbilirrubinemia: No», y 17 con suplementos o hitos posteriores a su último día. `node maqueta/tests/verificar-demo.js` suma esas dos reglas: 30 pacientes, completitud media 92 %. `prisma/demo-cohort.json` regenerado con `scripts/export-demo-cohort.ts`; se dejó como estaba el modelo de ictericia de un paciente, que el producto todavía no tiene (PED-39). `pnpm check` en verde, con PostgreSQL local.
- **Blocker:** none

### TASK-002 — Epicrisis solo con lo positivo y hoja de indicaciones al alta (PED-57, 58)
- **State:** DONE
- **Depends on:** TASK-001
- **Owner:** orchestrator
- **Acceptance:** docs/16 §3.
- **Evidence:** `node maqueta/tests/verificar-pedidos-7.js` → 192 casos: el ejemplo del médico (3 días por ictericia, seis apartados), los 30 pacientes sin huecos escritos, y cada respuesta positiva de Hospitalización y Egreso llega al texto. Esa última prueba encontró dos omisiones, ya corregidas: un fallecido sin fecha ni causa no figuraba como tal, y un germen «Otro» sin detalle no salía. Una prueba con 4.000 ingresos incompletos al azar encontró otra: se perdían los gases si faltaban los datos de la recepción. Las demás `verificar-*.js`, en verde; las que comprueban el texto con «sin responder» ahora usan el armado completo.
  En Chromium: el botón abre la plantilla; abrir y cerrar no guarda; lo escrito se guarda, también con Escape; reemplazar un texto propio pide un segundo clic; Word y PDF de una página; con «Fallecido» no aparece; con la epicrisis firmada es de solo lectura. Con un estado guardado de la versión anterior se rearman las epicrisis de ejemplo, y no las firmadas ni las editadas por una persona. 390 px sin desborde y consola sin errores.
  `pnpm check` en verde: 663 pruebas, con PostgreSQL local. `recorrido4.spec.ts`: la epicrisis completa coincide con la del producto; el paso del PDF no se pudo correr en local porque falta Gotenberg (503); pasó en el CI.
  CI del PR #25, commit 439dc9d (run 52522235688): en verde, 663 pruebas y 39 recorridos de punta a punta, incluido el PDF del recorrido 4. Unido a `main` el 30/12/2026 (f189372) con el CI de `main` en verde (run 52862259817). Maqueta publicada en GitHub Pages (run 52862259789): los archivos principales de la web son iguales a los de `main`.
- **Blocker:** none

### TASK-003 — Cerrar las preguntas para el servicio
- **State:** BLOCKED
- **Depends on:** TASK-002
- **Owner:** orchestrator
- **Acceptance:** docs/16 §4 sin preguntas abiertas.
- **Evidence:** pending
- **Blocker:** respuesta del médico a P26, P27 y P28 (y P24, de docs/15).

### TASK-004 — Llevar PED-57 y PED-58 al producto
- **State:** BLOCKED
- **Depends on:** TASK-003
- **Owner:** orchestrator
- **Acceptance:** docs/16 §5, paso 3: epicrisis concisa en `src/clinical-engine/drafts.ts` con los mismos casos de prueba, botón y hoja en el egreso con permisos y auditoría en el servidor, y sin `{ complete: true }` en `tests/contrast/drafts.test.ts` ni en `tests/e2e/recorrido4.spec.ts`. Va junto con TASK-007 de `maqueta-respuestas-medico-diciembre.md`.
- **Evidence:** pending
- **Blocker:** validación médica de la maqueta.
