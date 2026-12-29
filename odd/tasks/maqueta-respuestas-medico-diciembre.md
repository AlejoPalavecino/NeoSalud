# Feature: Maqueta · Respuestas del médico (28/12/2026)

- **Spec:** docs/15-respuestas-medico-diciembre.md
- **Design:** #diseno-tecnico
- **Approval:** pedido directo de la conversación del 29/12/2026: analizar, planificar y desarrollar en la maqueta

## Diseno tecnico

- Solo `maqueta/`. El producto se pone al día después de validar (TASK-007).
- El peso de trabajo es una función pura de `arrest.js`; la usan la hoja de paro, la de indicaciones y Nutrición. Se guarda en `hosp.workWeights` (historial, no se pisa).
- La hoja de indicaciones se arma una sola vez como modelo de filas (`xlsx.js`) y de ahí salen el Excel y la versión imprimible.
- Las claves guardadas no cambian (`screenFei`, `screenOea`, `screenAbr`): cambia lo que se ve.
- El rol de Obstetricia suma dos permisos, «Cargar recepciones» y «Ver historias clínicas». Los roles existentes los tienen según lo que ya podían hacer.

## Tasks

### TASK-001 — Hoja de paro: correcciones, peso de trabajo y formato (PED-46, 47, 48)
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** docs/15 §3, filas 46 a 48.
- **Evidence:** `node maqueta/tests/verificar-pedidos-4.js` → 80 casos OK: dosis corregidas, cortes del tubo, las dos marcas de surfactante, catéteres, redondeo y 12 casos del peso de trabajo. En Chromium: el PDF de la hoja sale en una sola A4 con seis pacientes de demostración y con la hoja antes de nacer; definir un peso sin motivo o en kilos se rechaza; cargar un peso real no pisa el peso de trabajo; Enfermería no ve el formulario; a 390 px no hay desborde; sin errores de consola. `pnpm check` en verde.
- **Blocker:** none

### TASK-002 — Logo e institución (PED-49)
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** docs/15 §3, fila 49.
- **Evidence:** `maqueta/brand.js` con el logo extraído del Excel del servicio. En Chromium: el logo sale en el ingreso (PDF y Word) y en la hoja de paro, que sigue en una sola A4; un estado guardado con el nombre de ejemplo pasa al del hospital; si Jefatura quita el logo, no vuelve a aparecer al recargar. `verificar-pedidos-6.js` controla el PNG. `pnpm check` en verde.
- **Blocker:** none

### TASK-003 — Indicaciones: textos y hoja del servicio (PED-50, 51)
- **State:** DONE
- **Depends on:** TASK-001, TASK-002
- **Owner:** orchestrator
- **Acceptance:** docs/15 §3, filas 50 y 51.
- **Evidence:** `verificar-pedidos-6.js`: los 4 modelos combinados con los 6 soportes (28 hojas) no pierden ninguna línea; medicación, encabezados desconocidos, hoja vacía y texto escapado. Excel descargado desde Chromium y abierto con openpyxl y LibreOffice: logo, 33 columnas, turnos desde las 6, listas `FarmacosHE` y `ViasHE`, sin protección, una página apaisada. El PDF sale en una A4 apaisada (UCI, UTI y básico). Un estado guardado con halo lo pierde con auditoría; el texto de ejemplo de Ictericia pasa al del médico; al pasar de básico a UTI se suelta el modelo Ictericia. No se abrió con Microsoft Excel: falta esa prueba. `pnpm check` en verde.
- **Blocker:** none

### TASK-004 — Nutrición, pesquisas y texto del ingreso (PED-52, 53, 54)
- **State:** DONE
- **Depends on:** TASK-001
- **Owner:** orchestrator
- **Acceptance:** docs/15 §3, filas 52 a 54.
- **Evidence:** `verificar-pedidos-6.js`: orden y velocidades con controles de otra fecha, misma medida del mismo día rechazada, nombres y opciones de las pesquisas, epicrisis con y sin ampliada y AABR, ingreso de los 30 pacientes sin códigos. En Chromium: un control de otra fecha se carga, se ve en su lugar y en las curvas, y se borra con motivo; un estado guardado con las opciones viejas de ABR y un borrador con códigos se actualizan (lo descartado queda en la auditoría); ningún texto visible dice FEI, OEA ni ABR; 390 px sin desborde. `pnpm check` en verde.
- **Corrección de cálculo:** la velocidad de talla y de CC salía inflada cuando el control anterior no traía la medida (dividía por los días desde ese control). Corregido en la maqueta. El producto (`src/clinical-engine/series.ts`) todavía lo tiene: va en TASK-007.
- **Blocker:** none

### TASK-005 — Obstetricia y foto de Recepciones (PED-55, 56)
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** docs/15 §3, filas 55 y 56.
- **Evidence:** en Chromium, con un estado guardado sin el rol: se suma Obstetricia y los demás roles conservan lo que podían hacer. La obstetra ve solo Recepciones; forzando los otros 9 enlaces y la ficha de un paciente, vuelve a Recepciones; no aparecen «Internar», «Ver ingreso» ni el nivel de cuidados. Foto sin datos: avisa y no agrega un renglón; con datos pide el origen, lo guarda y lo anota en la auditoría; «otro renglón» conserva la foto y el origen. 390 px sin desborde. `verificar-pedidos-6.js` (permisos del rol). `pnpm check` en verde.
- **Blocker:** none

### TASK-006 — Cerrar las preguntas que quedan
- **State:** BLOCKED
- **Depends on:** TASK-001, TASK-003, TASK-004, TASK-005
- **Owner:** orchestrator
- **Acceptance:** docs/15 §5 sin preguntas abiertas.
- **Evidence:** pending
- **Blocker:** respuestas del médico (P17 a P24) y decisión de Alejo sobre la foto (P25).

### TASK-007 — Llevar PED-33 a PED-56 al producto
- **State:** BLOCKED
- **Depends on:** TASK-006
- **Owner:** orchestrator
- **Acceptance:** docs/15 §6, paso 7; `tests/contrast/pending-maqueta.ts` y `pending-epicrisis.ts` borrados y contraste completo en verde. Incluye corregir la velocidad de talla y CC en `src/clinical-engine/series.ts` (ver TASK-004).
- **Evidence:** pending
- **Blocker:** validación médica de la maqueta. Reemplaza a TASK-011 de `maqueta-pedidos-reunion-diciembre.md`.
