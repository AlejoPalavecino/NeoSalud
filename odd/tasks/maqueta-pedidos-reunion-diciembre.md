# Feature: Maqueta · Hoja de paro y vademécum

- **Spec:** docs/14-pedidos-medico-reunion-diciembre.md
- **Design:** #diseno-tecnico
- **Approval:** approved

## Diseno tecnico

- Solo `maqueta/`. Rama `claude/maqueta-hoja-paro-vademecum`; merge a `main` autorizado por Alejo el 22/12/2026 para que el médico la recorra solo (publica Pages).
- `arrest.js`: fórmulas puras. `vademecum.js`: datos generados por script desde el Excel. `catalogs.js`: comparación y actualización, puras.
- **Sin IA** en esta etapa (Alejo, 22/12/2026): la foto de Recepciones se transcribe a mano.
- `docview.js`: lee el texto de un documento y lo separa en bloques; lo usan la pantalla, el PDF y el Word. `xlsx.js`: Excel sin dependencias.
- **Contraste:** las diferencias pendientes de llevar a `src/` están declaradas en `tests/contrast/pending-maqueta.ts`; el resto se sigue comparando.
- El estado guardado suma `catalogs` sin subir `STATE_VERSION`: no se pierde lo ya cargado.

## Tasks

### TASK-001 — Hoja de paro imprimible (PED-33)
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** los resultados coinciden con el Excel a 1.755 g; el tubo sigue los cortes del PDF; sin peso utilizable no calcula; se imprime en una hoja y queda en la auditoría.
- **Evidence:** Local, 22/12/2026. `node maqueta/tests/verificar-pedidos-4.js`: 61 casos verdes (con TASK-002). Chromium: paciente sin peso y con peso en kilos no calculan ni ofrecen imprimir; con controles propone el último; PDF A4 de 1 página; sin desborde a 390 px; consola sin errores. Las otras `verificar-*.js` verdes y contraste 348/348.
- **Blocker:** none

### TASK-002 — Vademécum, vías y dieta actualizables (PED-34)
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** se busca, agrega, edita, desactiva y actualiza desde una lista pegada, con vista previa y auditoría; solo Jefatura modifica; nada se borra.
- **Evidence:** Local, 22/12/2026. Mismos 61 casos: pegar la misma lista da 0 cambios. Chromium: alta, rechazo de vacío y de repetido, comparación y aplicación con Jefatura; con planta, sin botones de edición; un estado guardado sin catálogos los suma al abrir.
- **Blocker:** none

### TASK-003 — Lista de la reunión
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** docs/14 §1 clasifica cada pedido en modificar, crear, eliminar, ya estaba o fuera de etapa.
- **Evidence:** Local, 22/12/2026. Notas y transcripción contrastadas con la maqueta; docs/14 §1.1 a §1.6. Sin IA, por decisión de Alejo.
- **Blocker:** none

### TASK-004 — Hoja de paro antes de nacer, peso y curvas (PED-35, 36, 37)
- **State:** DONE
- **Depends on:** TASK-001
- **Owner:** orchestrator
- **Acceptance:** docs/14 §3 bis, filas 35 a 37.
- **Evidence:** Local, 22/12/2026. `verificar-pedidos-5.js` (35 casos en total). Chromium: hoja antes de nacer calcula, imprime y no crea paciente; actualizar el peso recalcula la hoja, agrega el punto a la curva y no toca el peso al nacer; Dirección no puede modificar. PDF: resumen nutricional 2 páginas, hoja de paro 1.
- **Blocker:** none

### TASK-005 — Indicaciones: Respiratorio, Ictericia y Excel (PED-38, 39, 40)
- **State:** DONE
- **Depends on:** TASK-003
- **Owner:** orchestrator
- **Acceptance:** docs/14 §3 bis, filas 38 a 40.
- **Evidence:** Local, 22/12/2026. Mismos 35 casos. Un estado guardado viejo migró bloques e Ictericia con auditoría. El Excel abrió en Microsoft Excel con sus 3 hojas y la lista desplegable; se corrigió el alto de renglones que cortaba indicaciones al imprimir.
- **Blocker:** none

### TASK-006 — Prematurez y screening (PED-42)
- **State:** DONE
- **Depends on:** TASK-003
- **Owner:** orchestrator
- **Acceptance:** docs/14 §3 bis, fila 42.
- **Evidence:** Local, 22/12/2026. Mismos 35 casos y exportación (264 columnas). Chromium: en un RN de término quedan «Opcional» y sin pendientes. Contraste con el producto: 32 de 348 en rojo a propósito (29 de la pestaña, 2 de exportación por 7 columnas nuevas, 1 borrador por Ictericia), hasta llevarlo a `src/`.
- **Blocker:** none

### TASK-007 — Documentos, foto, resumen rápido e historial (PED-41, 43, 44, 45)
- **State:** DONE
- **Depends on:** TASK-003
- **Owner:** orchestrator
- **Acceptance:** docs/14 §3 bis, filas 41 y 43 a 45.
- **Evidence:** Local, 22/12/2026. Los ingresos y epicrisis de los 30 pacientes conservan todas las palabras. Word abrió el ingreso con logo; PDF de epicrisis 4 páginas. Chromium: foto ficticia al lado del formulario, conservada al pasar de renglón y ausente del estado guardado; baja sin motivo rechazada; 450 vistas sin errores; sin desborde a 390 px.
- **Blocker:** none

### TASK-008 — Carteles «Pendiente de decisión» y publicación
- **State:** DONE
- **Depends on:** TASK-001, TASK-002, TASK-004, TASK-005, TASK-006, TASK-007
- **Owner:** orchestrator
- **Acceptance:** cada pregunta de docs/14 §4 se ve con su número en la pantalla que corresponde y en Inicio; la hoja de paro impresa lleva marca de agua y sigue en una página; las pruebas de contraste pasan sin ocultar diferencias no declaradas. La CI y la publicación quedan registradas en el PR #23.
- **Evidence:** Local, 22/12/2026. Chromium a 1280 y 390 px: 16 preguntas y 3 envíos en Inicio y en su pantalla, sin desborde ni errores; estado guardado con la versión publicada (v69) carga bien en la nueva; PDF de la hoja de paro, 1 página con marca de agua. Contraste 348/348 y los 8 `verificar-*.js` en verde.
- **Blocker:** none

### TASK-009 — Aplicar las respuestas de la hoja de paro
- **State:** DONE
- **Depends on:** TASK-008
- **Owner:** orchestrator
- **Acceptance:** docs/14 §4.1, filas 1 a 9 y 16, con sus casos de prueba.
- **Evidence:** respuestas del 28/12/2026 (docs/15), aplicadas en TASK-001 de `maqueta-respuestas-medico-diciembre.md` (PED-46 a 48).
- **Blocker:** none

### TASK-010 — Aplicar las respuestas de vademécum, indicaciones y screening
- **State:** DONE
- **Depends on:** TASK-008
- **Owner:** orchestrator
- **Acceptance:** docs/14 §4.1, filas 10 a 15; logo, Excel y textos del servicio cargados.
- **Evidence:** respuestas del 28/12/2026 (docs/15), aplicadas en TASK-002, 003, 004 de `maqueta-respuestas-medico-diciembre.md` (PED-49 a 53). El vademécum ya lo editaba la jefatura.
- **Blocker:** none

### TASK-011 — Llevar PED-33 a PED-45 al producto
- **State:** BLOCKED
- **Depends on:** TASK-009, TASK-010
- **Owner:** orchestrator
- **Acceptance:** docs/14 §5; `tests/contrast/pending-maqueta.ts` borrado y contraste completo en verde.
- **Evidence:** pending
- **Blocker:** validación médica de la maqueta. La reemplaza TASK-007 de `maqueta-respuestas-medico-diciembre.md`.
