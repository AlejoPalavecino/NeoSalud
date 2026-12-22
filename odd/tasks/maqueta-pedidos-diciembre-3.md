# Feature: Maqueta · Pedidos del médico, tercera tanda

- **Spec:** docs/13-pedidos-medico-diciembre-3.md
- **Design:** #diseno-tecnico
- **Approval:** approved (corte 1, 16/12/2026)

Devolución del 15/12/2026 (dos audios y un mensaje). El 16/12/2026 el usuario pidió arrancar por el corte 1 en la maqueta, con las propuestas D24 y D31 tal como están en la spec. El corte 2 se hizo el 16/12/2026 y el corte 3 el 22/12/2026.

## Diseno tecnico

- Solo `maqueta/` y su guía; el producto (`src/`) es una tarea posterior.
- Rama `claude/peaceful-dirac-568u4j`. Un commit por tarea; sin merge a `main` (publica Pages).
- **Contraste en rojo a propósito**, como en las tandas anteriores: `tests/contrast/*` falla en lo que cambie hasta que el producto se ponga al día.
- **«Hoy» por paciente (PED-32):** los datos demo están armados al `REF_DATE` (22/11/2026). `ENG.todayFor(p)` devuelve el `REF_DATE` para los pacientes ingresados hasta esa fecha y la fecha real del equipo (nunca anterior al ingreso) para los cargados después. `ENG.latestToday()` es el máximo de las fechas nuevas (nacimiento en la recepción, ingreso rápido). Se usa en el corte del resumen, días de vida y de internación, días por nivel, cambio de nivel, aislamiento, catéteres en uso y fecha propuesta de los eventos nuevos.
- **EG corregida (PED-31):** `ENG.correctedGa(p, fecha)` = EG al nacer + días de vida. Sin días de EG se cuenta desde +0 y se marca «≈». Se muestra en las cabeceras de la historia y de Hospitalización y epicrisis, solo con el paciente internado y < 44 semanas.
- **Opciones anteriores (PED-22, D24):** un campo `select` puede declarar `legacy: { valor: rótulo }`; el valor cargado se muestra con ese rótulo y no se ofrece para cargas nuevas. El diccionario de datos lo lista.

## Tasks

### TASK-001 — Corte 1: fecha de corte, cabecera, método de EG y suplementos (PED-32, PED-31, PED-22, PED-25)
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** un paciente cargado en diciembre puede elegir cualquier fecha de corte entre su ingreso y hoy, y el resumen cuenta sus registros. En Hospitalización y epicrisis, la cabecera muestra la EG corregida y los botones «Cambiar nivel de cuidados» e «Indicar aislamiento», que funcionan igual que en la ficha de ingreso. El método de EG ofrece FUM, eco precoz (< 14 sem), eco tardía (≥ 14 sem) y Capurro/Ballard; «< 20 sem» ya cargado se ve como «opción anterior». Nutrición suma vitaminas A-C-D, fosfato y calcio (día de inicio), en la epicrisis (solo los registrados) y en la exportación.
- **Evidence:** Local, 16/12/2026.
  - `node maqueta/tests/verificar-pedidos-3.js` (nuevo): 27 casos verdes. Cubre `todayFor` (demo, diciembre, ingreso a futuro, sin fechas), el resumen de un paciente ficticio ingresado el 14/12 con CPAP (con el corte de hoy cuenta «CPAP 2 d»; con corte 13/12 «Sin eventos respiratorios registrados»), EG corregida (28+3 en el día 10 → 29+6, día 0, cambio de semana, EG sin días «≈ 30+3», sin EG, sin nacimiento, fecha anterior al nacimiento), las opciones del método de EG y los suplementos (solo los registrados; vacío no es 0).
  - Las otras `verificar-*.js` siguen verdes; la exportación pasa a 242 columnas (175 del esquema).
  - Navegador (localhost:5180, Dra. Carolina Méndez):
    - Ingreso rápido «Ficticia Diciembre» (nacimiento e ingreso 14/12, 30+2, 1.400 g, UCI): cabecera de la historia y de Hospitalización «30+2 semanas · 1.400 g · día 2 de vida · EG corregida 30+4 · UCI».
    - Botones en la cabecera de Hospitalización: «Cambiar nivel de cuidados | Indicar aislamiento | Ficha de ingreso». Fecha del cambio de nivel 14/12–16/12; UCI → UTI 2 queda en la cabecera, sin salir de la pantalla, y en la auditoría («Descenso: UCI → UTI 2»). Aislamiento «Desde» con máximo 16/12.
    - «Descargar resumen de internación»: corte 16/12, mínimo 14/12, máximo 16/12. Elegir 15/12 actualiza la vista previa («Paciente internado al 15/12/2026»).
    - Paciente demo con «Ecografía precoz (< 20 sem)» cargado a mano: el selector muestra las cuatro opciones nuevas y la anterior marcada «· opción anterior». Paciente demo: «EG corregida 39+1» al 22/11.
    - Consola sin errores.
  - Contraste (`tests/contrast`): 62/348 rojos a propósito. `drafts` 60, por la línea «Suplementos:» de la epicrisis y el método de EG de la cohorte. `export-table` 2, por las tres columnas nuevas. Antes del corte: 348/348.
- **Blocker:** none
- **Fuera de alcance:** la EG corregida no se agregó a la tarjeta de la cuna en la unidad (falta espacio; queda para validar con el médico). La cohorte demo pasa a usar las opciones nuevas del método de EG.
- **Para el producto:** `gaMethod` en `src/clinical-schema/sections/admission.ts` y `prisma/demo-cohort.json`, sin migrar los valores «< 20 sem». Los tres suplementos en `src/clinical-schema/sections/hospitalization.ts`, con la línea de la epicrisis en `src/clinical-engine/drafts.ts`. La EG corregida como función pura del motor, con tests, en las cabeceras. En el producto el corte ya usa `todayAR()`: falta solo un e2e que elija un corte distinto de hoy.

### TASK-002 — Corte 2: «+ Respiratorio» sin habilitación y sección 6 con 6.1–6.5 y guiones (PED-23, PED-24)
- **State:** DONE
- **Depends on:** TASK-001
- **Owner:** orchestrator
- **Acceptance:** «+ Respiratorio» se elige siempre. El selector «Soporte a indicar» (VMI / VNI / CNAF / naricera) arma el bloque sin tocar la cronología; sin elegir, vale la modalidad registrada, y sin modalidad queda «_____». Los bloques del borrador van 6.1–6.4, Respiratorio es 6.5 (antes que Ictericia, 6.6) y cada indicación lleva guion, sin número.
- **Decisiones:** el 16/12/2026 el usuario eligió la numeración 6.1–6.5 (D26) y pidió arrancar con D25 como está en la spec.
- **Evidence:** Local, 16/12/2026.
  - `node maqueta/tests/verificar-pedidos-3.js`: 39 casos verdes (12 del corte 2). Cubre: modelo UCI con 6.1–6.4 y guiones, ninguna línea «N. »; Respiratorio sin soporte registrado → «6.5 Soporte respiratorio:» con modalidad «_____»; bloque CNAF elegido a mano, sin VMI ni VNI y sin eventos respiratorios nuevos; con VMC registrado, 6.5 VMI antes de 6.6 Ictericia; el bloque elegido manda sobre la modalidad registrada.
  - Las otras `verificar-*.js` siguen verdes: la hoja de indicaciones y el punto 3 de la epicrisis no cambian.
  - Navegador (localhost:5180, Dra. Carolina Méndez), ingreso rápido «Ficticio Resp» (33 sem, UTI 1, sin soporte):
    - «+ Respiratorio» habilitado. El selector ofrece «Sin elegir (queda «_____» para completar)», VMI, VNI, CNAF y naricera.
    - Al elegir CNAF, la ayuda dice «suma el bloque «CNAF» (elegido acá; la cronología respiratoria no cambia)».
    - El borrador sale con 6.1–6.5 y «6.5 Soporte respiratorio · CNAF:»; `respEvents` sigue vacío.
    - Auditoría: «Complemento de indicaciones sumado: Respiratorio» y «Bloque respiratorio de las indicaciones: Sin elegir (según la modalidad registrada) → Respiratorio · CNAF».
    - Consola sin errores.
  - Contraste (`tests/contrast`): 30 rojos a propósito en `drafts` (borradores de ingreso con la sección 6 nueva); el resto, verde.
- **Blocker:** none
- **Pendiente del médico (M9):** el archivo con la corrección del texto de «+ Respiratorio». Los bloques conservan su texto y su encabezado «Soporte respiratorio · …»; el médico lo llama «cuidados respiratorios» y se ajusta cuando llegue el archivo.
- **Para el producto:** `numberIndications`, `resolveIndications` y `respAddon` en `src/clinical-engine/drafts.ts`, más el encabezado de los complementos sin título. Agregar `indicationRespBlock` en `_meta`, con su auditoría y la foto del borrador. En `indication-picker.tsx`, sacar el bloqueo y sumar el selector. Revisar `pendingPlaceholders`, la hoja de indicaciones y los tests que esperan «1. …».

### TASK-003 — Corte 3: neurología (PED-26 a PED-30)
- **State:** DONE
- **Depends on:** TASK-002
- **Owner:** orchestrator
- **Acceptance:** las de PED-26 a PED-30 en la spec: frase exacta de la hipotermia completa, EEGa con crisis en el resumen, tratamiento de las convulsiones con el fármaco que queda, dilatación ventricular con punciones y derivación, y párrafo neurológico en orden solo con lo registrado.
- **Decisiones:** el 22/12/2026 el usuario pidió arrancar el corte 3; se tomaron D27–D30 como están en la spec. D28 y D30 siguen a confirmar con el médico.
- **Evidence:** Local, 22/12/2026.
  - `node maqueta/tests/verificar-pedidos-3.js`: 74 casos verdes (35 del corte 3): frases, valores sin responder, podas, crisis eléctricas («Pendiente» no es «No»), migración del tratamiento y pacientes demo.
  - Las otras `verificar-*.js` verdes; la exportación pasa a 257 columnas (188 del esquema + 67 derivadas).
  - Navegador (Chromium, Dra. Elena Torres), *Agustina Medina*: las ramas se abren y se cierran; aviso por un fármaco que no figura entre los usados; «Ninguno» desmarca el resto; cambiar el tipo de estudio descarta el hallazgo con auditoría; pasar convulsiones, hipotermia y dilatación a «No» descarta y audita sus respuestas. Un estado guardado con «Sin cirugía» abre como «Sin dispositivo». Sin desborde a 390 px y consola sin errores.
  - Contraste (`tests/contrast`): 68 rojos a propósito hasta que el producto se ponga al día; el resto de los tests unitarios, verde.
- **Blocker:** none
- **De paso:** un caso del corte 1 de `verificar-pedidos-3.js` contaba días de CPAP hasta la fecha real y fallaba con el paso de los días; ahora usa una fecha fija.
- **Para el producto:** campos nuevos en `src/clinical-schema/sections/hospitalization.ts`; tipos y resultado de EEG en `timelines.ts`; el contexto `neuroImaging` debe contar solo ecografía, RMN y TAC (`context.ts`, `census.ts`, `events.ts`, `use-record-state.tsx`); derivadas, borradores y exportación en `src/clinical-engine`. Migración de base: `neuro.hydroSurgery` pasa de texto a lista. Regenerar `prisma/demo-cohort.json`.
