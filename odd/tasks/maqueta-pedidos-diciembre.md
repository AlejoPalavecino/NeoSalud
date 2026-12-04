# Feature: Maqueta · Pedidos del médico de diciembre

- **Spec:** docs/11-pedidos-medico-diciembre.md
- **Design:** #diseno-tecnico
- **Approval:** approved

Audios del 03/12/2026. El usuario aprobó D1–D4 el 04/12/2026 y pidió implementarlo primero en la maqueta.

## Diseno tecnico

- Solo `maqueta/` y su guía; el producto (`src/`) es una tarea posterior.
- Cálculos nuevos en `engine.js` (puro); estado guardado migrado en `prepareState` o con `STATE_VERSION`.
- Rama `maqueta-pedidos-diciembre`, un commit por tarea, PR contra `main` sin merge (main publica Pages).

## Tasks

### TASK-001 — Aislamiento con cuatro tipos combinables (PED-03)
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Contacto, Gotas, Respiratorio y Protector combinables en cualquier nivel; estado viejo migrado; estadística cuenta cada tipo.
- **Evidence:** Navegador (localhost:5180): estado guardado con «Contacto y gotas» y «Aéreo» abre migrado a [Contacto, Gotas] y [Respiratorio]; guardar sin precauciones muestra «Marcá al menos una precaución»; Contacto + Protector se guarda y audita («Aislamiento: respiratorio → Aislamiento: contacto + protector»); consola sin errores. `node maqueta/tests/verificar-calculadoras.js` en verde.
- **Blocker:** none

### TASK-002 — Nivel elegido por el médico y 12 cunas del servicio (PED-01, PED-02)
- **State:** IN_PROGRESS
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Capacidad única editable (12); mapa por nivel sin tope; aviso de sobreocupación sin bloqueo; sin preguntas de criterios.
- **Evidence:** —
- **Blocker:** none

### TASK-003 — Indicaciones: modelos UCI / UTI / Básico + Respiratorio e Ictericia (PED-04)
- **State:** PLANNED
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Modelo preseleccionado por nivel; Respiratorio solo con soporte; borrador suma base + complementos; auditoría.
- **Evidence:** —
- **Blocker:** none

### TASK-004 — Exportación con todas las variables (PED-05)
- **State:** PLANNED
- **Depends on:** TASK-001, TASK-002
- **Owner:** orchestrator
- **Acceptance:** Base maestra y pseudonimizado con todas las variables del esquema más derivadas; vacío = sin responder; días por nivel suman la estadía.
- **Evidence:** —
- **Blocker:** none

### TASK-005 — Recepciones (PED-06)
- **State:** PLANNED
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Libro de nacimientos, alta por formulario o foto simulada, «Internar» sin duplicar datos.
- **Evidence:** —
- **Blocker:** none

### TASK-006 — Demo completa y guía (PED-07)
- **State:** PLANNED
- **Depends on:** TASK-001..TASK-005
- **Owner:** orchestrator
- **Acceptance:** ≤ 12 internados, fichas completas, recorridos de punta a punta, guía y guion actualizados.
- **Evidence:** —
- **Blocker:** none

### TASK-007 — Confirmar con el médico (D5–D7)
- **State:** BLOCKED
- **Depends on:** TASK-006
- **Owner:** usuario
- **Acceptance:** Planilla de referencia, planilla de recepción en blanco y textos de modelos de indicaciones.
- **Evidence:** —
- **Blocker:** Respuesta del médico.
