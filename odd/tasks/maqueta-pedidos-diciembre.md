# Feature: Maqueta · Pedidos del médico de diciembre

- **Spec:** docs/11-pedidos-medico-diciembre.md
- **Design:** #diseno-tecnico
- **Approval:** approved

Audios del 03/12/2026. El usuario aprobó D1–D4 el 04/12/2026 y pidió implementarlo primero en la maqueta.

## Diseno tecnico

- Solo `maqueta/` y su guía; el producto (`src/`) es una tarea posterior.
- Cálculos nuevos en `engine.js` (puro); estado guardado migrado en `prepareState` o con `STATE_VERSION`.
- Rama `maqueta-pedidos-diciembre`, un commit por tarea, PR contra `main` sin merge (main publica Pages).
- **Contraste en rojo a propósito** (decisión del usuario, 04/12/2026): `tests/contrast/*` carga la maqueta y compara con el producto; mientras el producto no se pone al día, fallan los casos de aislamiento, indicaciones y lo que cambie después. Se anota en cada tarea; el producto se actualiza en otra rama antes de mergear a `main`.

## Tasks

### TASK-001 — Aislamiento con cuatro tipos combinables (PED-03)
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Contacto, Gotas, Respiratorio y Protector combinables en cualquier nivel; estado viejo migrado; estadística cuenta cada tipo.
- **Evidence:** Navegador (localhost:5180): estado guardado con «Contacto y gotas» y «Aéreo» abre migrado a [Contacto, Gotas] y [Respiratorio]; guardar sin precauciones muestra «Marcá al menos una precaución»; Contacto + Protector se guarda y audita («Aislamiento: respiratorio → Aislamiento: contacto + protector»); consola sin errores. `node maqueta/tests/verificar-calculadoras.js` en verde.
- **Blocker:** none

### TASK-002 — Nivel elegido por el médico y 12 cunas del servicio (PED-01, PED-02)
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Capacidad única editable (12); mapa por nivel sin tope; aviso de sobreocupación sin bloqueo; sin preguntas de criterios.
- **Evidence:** Navegador: con la demo actual (19 internados) Inicio muestra «Sobreocupación: 7 más que las 12 cunas» y el aviso ámbar; el mapa lista UCI/UTI 1/UTI 2/CE con «n internados» y «Cunas libres 0 de 12». Configuración: cunas = 22 → «3 cunas libres de 22» y 3 cunas libres que abren el ingreso rápido sin nivel preelegido; cunas = 0 se rechaza; enlace al protocolo muestra «Ver protocolo» junto al selector. Estadísticas → Población: «Ocupación del servicio: 19 / 12 (158 %)». Consola sin errores. La demo baja a ≤ 12 internados en TASK-006.
- **Blocker:** none

### TASK-003 — Indicaciones: modelos UCI / UTI / Básico + Respiratorio e Ictericia (PED-04)
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Modelo preseleccionado por nivel; Respiratorio solo con soporte; borrador suma base + complementos; auditoría.
- **Evidence:** Navegador: Thiago Fernández (UTI 1, sin soporte) viene con «UTI» marcado y «+ Respiratorio» deshabilitado con el motivo; elegir Básico + Ictericia queda auditado y el borrador dice «6. INDICACIONES DE INGRESO · Modelo Básico + Ictericia» con las líneas del modelo y después las del complemento. Lucía Fernández (UTI 1 con soporte) arma «Modelo UTI + Respiratorio»; sin soporte el complemento respiratorio se excluye. Estado viejo: plantillas por patología → modelos + complementos y `tpl-icter` del paciente pasa a complemento. Se corrigió un `ReferenceError` propio en el encabezado del borrador. `verificar-calculadoras.js` verde. Contraste: `tests/contrast/drafts.test.ts` y `stats-tabs.test.ts` fallan a propósito (35/265) por aislamiento e indicaciones.
- **Blocker:** none

### TASK-004 — Exportación con todas las variables (PED-05)
- **State:** DONE
- **Depends on:** TASK-001, TASK-002
- **Owner:** orchestrator
- **Acceptance:** Base maestra y pseudonimizado con todas las variables del esquema más derivadas; vacío = sin responder; días por nivel suman la estadía.
- **Evidence:** `node maqueta/tests/verificar-exportacion.js` → «219 columnas (175 del esquema + 42 derivadas), 30 pacientes · todo verde»: columnas presentes (días UCI/UTI/CE, VM, CPAP, O2, CVU, CAU, PICC, CVC, antibióticos, DBP, ROP, NEC, cardiopatía), días por nivel = estadía en toda la cohorte y en un recorrido armado (19/10/0/11, 3 cambios, 1 escalada), antibióticos 10 + 7 = 17 y vacío sin cierre, paciente en blanco sin 0/«No» inventados, pseudonimizado sin identificatorios y fechas mm/aaaa, base con dd/mm/aaaa. Navegador: la descarga de la base trae 219 columnas × 30 filas, la pseudonimizada 211; la hoja «Base» muestra 24 columnas y el total; el diccionario lista 220 variables con las derivadas. `verificar-calculadoras.js` verde.
- **Blocker:** none

### TASK-005 — Recepciones (PED-06)
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Libro de nacimientos, alta por formulario o foto simulada, «Internar» sin duplicar datos.
- **Evidence:** Navegador: sección «Recepciones» en el menú con 34 nacimientos ficticios del último mes (16 vinculados a internados, «Ver ingreso»), KPIs de reanimación 18 %, internados 47 %, prematuros; buscador y filtro por destino. «Cargar foto de la planilla» abre la planilla ficticia junto al formulario (sin OCR, «A confirmar»); «¿Requirió reanimación? Sí» abre VPPI/CPAP/TET… y «Destino Neonatología» abre el nivel; al guardar, lo de ramas cerradas se descarta. «Internar» crea `RN de Valeria Quiroga` en UTI 1 con 16 datos tomados de la recepción, que en la ficha quedan deshabilitados con «Tomado de Recepciones (REC-2026-0035, 21/11/2026)»; queda en la auditoría. Dirección no ve los botones de alta. Desvío de la spec: los indicadores de recepciones están en la propia sección, no en Estadísticas.
- **Blocker:** none

### TASK-006 — Demo completa y guía (PED-07)
- **State:** DONE
- **Depends on:** TASK-001, TASK-002, TASK-003, TASK-004, TASK-005
- **Owner:** orchestrator
- **Acceptance:** ≤ 12 internados, fichas completas, recorridos de punta a punta, guía y guion actualizados.
- **Evidence:** `node maqueta/tests/verificar-demo.js` → «30 pacientes, 9 internados, completitud media 95 %, 29 recepciones · todo verde»: ≤ 12 internados; cada ficha ≥ 90 % de las preguntas que corresponden (salvo los dos ingresos pendientes, a propósito); todas las pestañas con datos; recorridos presentes (24+2 por los cuatro niveles hasta el alta, 31+3 con sepsis tardía por KPC y contacto, protector, CE + Ictericia, fallecido, ingreso pendiente, hipotermia terapéutica, recepción sin internación); antibióticos dentro de la lista cerrada (RED con «Colistina», que la ficha no permite elegir; GREEN con Amikacina). `verificar-exportacion.js` y `verificar-calculadoras.js` verdes. Navegador con la maqueta reiniciada: Inicio «9 internados · 3 cunas libres de 12 · 3 en aislamiento»; Thiago con aislamiento protector; Juan Cruz con Básico + Ictericia; el guion nuevo se ve en «Guion de recorridos»; consola sin errores nuevos. Se corrigió de paso que la poda de ramas borraba la ecografía y la RMN de las fichas de la guía (formato viejo sin «¿se realizó?»). Contraste: 36/265 fallan a propósito (`drafts.test.ts` 30, `stats-tabs.test.ts` 6).
- **Blocker:** none

### TASK-008 — La app no inventa respuestas al abrir
- **State:** DONE
- **Depends on:** TASK-006
- **Owner:** orchestrator
- **Acceptance:** Un paciente creado por el usuario queda «Sin responder» en todo lo que nadie cargó; la demo ficticia conserva sus respuestas.
- **Evidence:** `fillDerivedAnswers` (app.js, en cada carga y para todos los pacientes) se partió: la app solo migra formato viejo (ecografía/RMN, DAP) y calcula DBP a las 36 semanas con EG y días; lo deducido (Coombs, hipoglucemia, fototerapia, IAAS, accesos, estado al egreso…) pasó a `deriveDemoAnswers` en cohort.js y corre solo al crear la demo. Navegador: «RN de Prueba Ficticia» (30 sem, 1.400 g) recargado tiene Coombs, hipoglucemia, fototerapia, IAAS, etc. sin responder (antes: Negativo / Sí / Sí / No). De paso: la poda borraba la medicación al alta de 20 egresados (se respondía «¿requiere?» después); «Sin medicación» ya no queda con «Requiere: Sí»; nuevo caso de alta pendiente (*Juan Cruz Martínez*, falta la medicación al alta). `verificar-demo.js`, `verificar-exportacion.js` verdes; contraste igual que antes (36/265, los mismos dos archivos).
- **Blocker:** none

### TASK-007 — Confirmar con el médico (D5–D7)
- **State:** BLOCKED
- **Depends on:** TASK-006
- **Owner:** usuario
- **Acceptance:** Planilla de referencia, planilla de recepción en blanco y textos de modelos de indicaciones.
- **Evidence:** —
- **Blocker:** Respuesta del médico.
