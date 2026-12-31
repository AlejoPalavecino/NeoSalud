# Feature: Maqueta · Hoja de indicaciones editable y Tablero (30/12/2026)

- **Spec:** docs/17-hoja-editable-y-tablero.md
- **Design:** #diseno-tecnico
- **Approval:** pedido directo de la conversación del 30/12/2026: analizar lo que mandó el médico, aplicarlo en la maqueta y después en la aplicación

## Diseno tecnico

- `sheet.js` (hoja editable) e `indicators.js` (indicadores) son puros: sin pantalla ni estado. `dashboard.js` dibuja el Tablero.
- La hoja se guarda en `patient.indicationSheet` con el texto del ingreso del que salió, para avisar si ese texto cambia. Pantalla, PDF, Word y Excel salen de la misma grilla (`xlsx.js`).
- Los días-paciente y los días con soporte son dos cuentas distintas: la segunda incluye el día del egreso y nunca se usa para la ocupación.
- `STATE_VERSION` no cambia: lo guardado en cada navegador se completa al abrir, sin perder lo cargado.
- El historial de Recepciones de 2025 y 2026 se genera desde los pacientes ficticios, para que el Tablero tenga meses con datos.

## Tasks

### TASK-001 — Respuestas P17 a P25, hoja editable y Tablero (PED-59 a 68)
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** docs/17 §4.
- **Evidence:** `node maqueta/tests/verificar-pedidos-8.js` → 61 casos: los dos ejemplos del médico (cafeína y PHP) y el Tablero contra cuentas hechas a mano. Las otras diez `verificar-*.js`, en verde; la 4, 5, 6 y 7 se actualizaron por los cambios de P19, P21, P22 y P24. En Chromium a 1440 y 390 px: sin desborde y consola sin errores. Un estado guardado de la versión anterior abre y conserva lo cargado.
- **Blocker:** none

### TASK-002 — Cerrar las preguntas para el servicio
- **State:** BLOCKED
- **Depends on:** TASK-001
- **Owner:** orchestrator
- **Acceptance:** docs/17 §5 sin preguntas abiertas.
- **Evidence:** pending
- **Blocker:** respuestas del médico a P26 a P35.
