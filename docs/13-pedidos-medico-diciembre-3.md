# 13 · Pedidos del médico, tercera tanda (15/12/2026)

Devolución del jefe de Neonatología del 15/12/2026: **dos audios** (43 s y 1 min 03 s) y **un mensaje escrito**. Sigue el formato de [12 · Pedidos de diciembre, segunda tanda](./12-pedidos-medico-diciembre-2.md): **qué pidió**, **qué hay hoy** y **qué hay que cambiar**, con criterios de aceptación observables. Los identificadores siguen la numeración anterior (`PED-22` en adelante; decisiones desde `D24`, pendientes del médico desde `M9`).

Como en las tandas anteriores, todo cambio entra **primero en la maqueta** (`maqueta/`) para que el médico lo valide; el producto (`src/`) se actualiza después, en otra tarea.

> **Estado:** corte 1 en la maqueta y el producto (16/12/2026, D24 y D31 aprobadas). Corte 2 en la maqueta y el producto (16/12/2026): el usuario eligió la numeración 6.1–6.5 (D26) y pidió arrancar con D25 como está. Corte 3 en la maqueta (22/12/2026): el usuario pidió arrancar con D27–D30 como están propuestas; D28 y D30 siguen a confirmar con el médico. Falta pasarlo al producto. Ver `odd/tasks/maqueta-pedidos-diciembre-3.md`.

---

## 1. Qué mandó

### Audio 1 (43 s) · transcripción

> «Escuchame, Fabi, te mando unas modificaciones finales de lo que es general, de las distintas partes. No sé si se entienden. Por ejemplo, aparte de indicaciones: el ingreso viene con una numeración, 1. datos perinatales, 2. tal cosa, 3. tal cosa, y después vienen las indicaciones y vuelve a empezar una numeración, entonces se confunde eso. Entonces, lo que son indicaciones, dentro de las indicaciones […] poner guiones nada más, porque aparte, si por ahí uno borra uno, ya no queda correlativo, ¿se entiende? Entonces sacarle el numerito a la parte de las indicaciones. Ahora tengo que desarrollar las planillas como quiero que salgan, así las podemos dejar en eso listo.»

### Audio 2 (1 min 03 s) · transcripción

> «Lo otro que veo, está buenísimo porque me han agregado: cuando entro a la ficha de ingreso del paciente, en la portada sale que está hospitalizado y me da la opción de cambiar nivel de cuidados e indicar aislamiento. Pero cuando estoy en la pestaña de epicrisis y hospitalización, ahí estaría bueno que estén esas mismas opciones en la portada del paciente. A la izquierda están los pacientes; una vez que uno los selecciona, aparece en un recuadro de color arriba el paciente y dice hospitalizado, la edad gestacional, los días de vida, pero no me dice la edad gestacional corregida. Y no me da las opciones de cambiar nivel de cuidados: tengo que sí o sí ir a la ficha de ingreso. Eso se presta a confusión, porque si vos ya estás actualizando el paciente no tendrías que ir al ingreso para hacer cambios, sino hacerlo directamente en la pestaña de hospitalización y epicrisis.»

*(Transcripción automática local, revisada a mano. Las partes poco claras van entre corchetes.)*

### Mensaje escrito (resumen fiel)

- **Ingreso · método de EG:** FUM confiable; eco precoz (< 14 semanas); eco tardía (> 14 semanas); examen (Capurro/Ballard).
- **Sumar Respiratorio:** que no requiera habilitación, que se pueda elegir directamente; la indicación de soporte puede generarse después de la recepción.
- **Corregir el módulo «+ Respiratorio» «como lo mandé en el archivo»**; en indicaciones, sacar la numeración de cada línea y dejar un guion. El módulo de cuidados respiratorios, como **5.º ítem** después de «4. Exámenes, interconsultas y pendientes».
- **Nutrición:** hierro, zinc y vit. D (ya están); sumar **vit. ACD, fosfato y calcio**.
- **Neurología:**
  - Si «Hipotermia terapéutica» = Sí, que el resumen diga algo como «Recibe hipotermia terapéutica durante 72 h según protocolo, con recalentamiento sin complicaciones», con campos para las alternativas (interrupción anticipada por complicaciones, recalentamiento con convulsiones).
  - Estudios: sumar **EEG, EEGa y VideoEEG** (neuroimagen y electrofisiología).
  - Si «Convulsiones» = Sí, desplegar **anticonvulsivante 1, 2 y 3**, con opciones: fenobarbital, levetiracetam, difenilhidantoína, lidocaína, benzodiacepina, otro.
  - El paciente que ingresa por cuadro neurológico debe tener en su resumen: hipotermia (solo en asfixia perinatal), estudio electrofisiológico y resultado, tratamiento de las convulsiones, **fármaco que queda**, neuroimágenes, hemorragia intracerebral (prematuros), dilatación ventricular posthemorrágica, punciones evacuadoras y válvula de derivación (ventrículo-externa, ventrículo-subgaleal, «ventrículo-externa» repetido).
- **Resumen del paciente:** «dice fecha de corte pero no me deja elegir otro día, por eso me sale como incompleto».

### Corroboración entre audios y mensaje

| Tema | Audio | Mensaje | Observación |
| :--- | :--- | :--- | :--- |
| Sacar la numeración de las indicaciones | Audio 1 | Sí | **Mismo pedido.** El audio agrega el motivo: si se borra una línea, la numeración deja de ser correlativa. |
| Cambiar nivel / aislamiento y EG corregida en Hospitalización y epicrisis | Audio 2 | No | **Solo en el audio.** |
| Planillas de indicaciones | Audio 1 («tengo que desarrollar las planillas») | No | Es el Excel pendiente (M1). Nada que hacer hasta que llegue. |
| Resto (EG, respiratorio, nutrición, neurología, fecha de corte) | No | Sí | **Solo en el mensaje.** |

---

## 2. Qué hay hoy (verificado en la maqueta)

| Pedido | Hoy | Dónde |
| :--- | :--- | :--- |
| Método de EG | 3 opciones: «FUM confiable», «Ecografía precoz (< 20 sem)», «Examen físico (Capurro / Ballard)». No hay eco tardía; el corte es 20 sem, no 14. | `maqueta/schema.js` (`gaMethod`), `src/clinical-schema/sections/admission.ts` |
| «+ Respiratorio» | Deshabilitado si el paciente no tiene soporte registrado («se habilita cuando…»). Suma el bloque de la modalidad actual. | `maqueta/app.js` `indicationProfileHtml`, `maqueta/engine.js` `resolveIndications`; `src/components/record/indication-picker.tsx` |
| Numeración de indicaciones | Cada línea lleva número correlativo (1., 2., …) en toda la sección 6; los encabezados de bloque van sin número. | `engine.js` `numberIndications`; `src/clinical-engine/drafts.ts` |
| Suplementos | Hierro, vitamina D y zinc (día de inicio). | `schema.js` (`ironDay`, `vitDDay`, `zincDay`) |
| Hipotermia terapéutica | Sí/No, sin detalle. El resumen dice «Hipotermia terapéutica: Sí». | `schema.js` `h-neuro`; `engine.js` epicrisis |
| Estudios neuro | Cronología «Neuroimagen»: ecografía, RMN, TAC. Sin electrofisiología. | `timelines.js`; `src/clinical-schema/timelines.ts` |
| Convulsiones | Sí/No, sin tratamiento. | `schema.js` `h-neuro` |
| Hidrocefalia | «Hidrocefalia posthemorrágica» Sí/No → tratamiento: sin cirugía / reservorio / DVP. Sin punciones evacuadoras ni derivación ventrículo-externa o subgaleal. | `schema.js` `h-neuroimg` |
| Cabecera en Hospitalización y epicrisis | Nombre, estado, EG, peso, día de vida, nivel. **Sin EG corregida** y **sin** «Cambiar nivel de cuidados» ni «Indicar aislamiento» (solo en la ficha de ingreso). | `app.js` `viewHospEpicrisis` (cabecera `he-head`) |
| Fecha de corte del resumen | **Bug de la maqueta:** el selector va de la fecha de ingreso a `REF_DATE` (22/11/2026, el «hoy» fijo de los datos demo). Un paciente creado con fecha posterior (p. ej. 15/12) queda con mínimo > máximo y no se puede elegir ningún día; el resumen se arma al 22/11, antes del ingreso, y todo sale «incompleto». | `app.js` `openDocumentDownload`. **El producto usa la fecha real (`todayAR()`)**: el bug no está en `src/`. |

---

## 3. Especificaciones

### PED-22 · Método de estimación de la EG

**Cambio:** las opciones pasan a ser:

1. FUM confiable
2. Ecografía precoz (< 14 sem)
3. Ecografía tardía (≥ 14 sem)
4. Examen físico (Capurro / Ballard)

- **Migración (D24):** «Ecografía precoz (< 20 sem)» no se puede repartir entre precoz y tardía sin inventar (una eco de 16 semanas quedaba como «precoz»). Los valores cargados se conservan y se muestran como **«Ecografía precoz (< 20 sem) · opción anterior»**, que no se puede elegir en cargas nuevas; el médico la corrige si quiere. En la exportación sale tal cual.
**Aceptación:** un ingreso nuevo ofrece las 4 opciones; un paciente demo con «< 20 sem» la muestra como opción anterior y no cambia nada al abrirlo.

### PED-23 · «+ Respiratorio» sin habilitación

**Cambio:**
- El botón **«+ Respiratorio» siempre se puede elegir**, tenga o no soporte registrado.
- Si hay modalidad registrada (cronología respiratoria o recepción), se propone su bloque como hoy.
- Con «Respiratorio» sumado aparece el selector **«Soporte a indicar»: VMI / VNI / CNAF / Naricera de bajo flujo** (D25). Sin elegir, vale el bloque de la modalidad registrada; si no hay modalidad, se agrega «Modalidad a indicar (…): _____», pendiente para firmar. Lo elegido a mano manda sobre la modalidad registrada y queda en la auditoría; al quitar «Respiratorio» se borra.
- La elección es de la **indicación**, no de la ficha: **no** crea un evento en la cronología respiratoria (dato único: la modalidad se registra en Respiratorio).
- **Corrección del texto «como lo mandé en el archivo» (M9):** el archivo no llegó con este mensaje. Se aplica lo que el mensaje describe (guiones y 5.º ítem) y se pide el archivo para revisar el texto de los bloques.

**Aceptación:** un paciente sin soporte puede sumar Respiratorio y elegir CNAF; el borrador incluye el bloque CNAF; la cronología respiratoria no cambia.

### PED-24 · Indicaciones con guiones y respiratorio como 5.º ítem

**Cambio:**
- Las líneas de indicación dejan de numerarse y llevan **guion** («- Monitoreo cardiorrespiratorio…»). Una línea que el médico pegó con número no se renumera.
- Los encabezados de bloque se numeran como subítems de la sección 6 (D26, elegido por el usuario el 16/12/2026): **«6.1 FEN…», «6.2 Cuidados de enfermería…», «6.3 Indicaciones farmacológicas», «6.4 Exámenes, interconsultas y pendientes»** y, si se suma, **«6.5 Soporte respiratorio · …»** (siempre después de los bloques base, antes de otros complementos). Un complemento sin encabezado propio (Ictericia) lleva su nombre como encabezado (6.6 Ictericia).
- La hoja de indicaciones provisoria (D23) lo copia tal cual.
- Las **firmas ya validadas no cambian** (un ingreso firmado no se modifica).

**Aceptación:** un borrador nuevo no tiene ninguna línea «N. » dentro de la sección 6: los encabezados son «6.N» y las indicaciones «- »; borrar una línea no deja huecos; un ingreso firmado antes del cambio se ve igual que antes.

### PED-25 · Nutrición: vitaminas ACD, fosfato y calcio

**Cambio:** en «Suplementos» se suman **Vitaminas A-C-D (día de inicio)**, **Fosfato (día de inicio)** y **Calcio (día de inicio)**, con el mismo formato que hierro, vit. D y zinc. Lo vacío queda «sin responder». Columnas nuevas en la exportación. La epicrisis y el resumen suman la línea «Suplementos: hierro (DDV 28), …», solo con los registrados, o «sin inicio registrado».

**Aceptación:** los tres campos aparecen en la pestaña, en la epicrisis (suplementos) y en la exportación.

### PED-26 · Hipotermia terapéutica con detalle

**Cambio:** si «Hipotermia terapéutica» = Sí, se despliegan (D27):

| Campo | Opciones |
| :--- | :--- |
| Duración | Completa (72 h según protocolo) / Interrumpida antes de las 72 h |
| Motivo de la interrupción | texto (si interrumpida) |
| Recalentamiento | Sin complicaciones / Con convulsiones / Con otras complicaciones |
| Detalle | texto (si hubo complicaciones) |

- Frase fija en el resumen y la epicrisis (no IA, ADR-001), armada solo con lo registrado:
  - «Recibe hipotermia terapéutica durante 72 h según protocolo, con recalentamiento sin complicaciones.»
  - «Recibe hipotermia terapéutica, interrumpida antes de las 72 h (motivo: …); recalentamiento con convulsiones.»
  - Lo no respondido dice «sin responder».
- Si se pasa a No, la rama se poda y se audita.
- «Solo en asfixia perinatal»: la pregunta sigue visible para todos (no se deduce la asfixia); la frase solo aparece si la respuesta es Sí.

**Aceptación:** con duración completa y recalentamiento sin complicaciones, la epicrisis tiene exactamente la frase de ejemplo; al pasar a No, los subcampos se descartan con auditoría.

### PED-27 · Neuroimagen y electrofisiología

**Cambio:** la cronología «Neuroimagen» pasa a **«Neuroimagen y electrofisiología»**. Tipos nuevos: **EEG**, **EEGa (EEG de amplitud integrada)** y **VideoEEG**. Resultado (D28): Normal / Alterado sin crisis eléctricas / Con crisis eléctricas / Pendiente, más observaciones.
- Derivadas: estudios electrofisiológicos (n), alguna crisis eléctrica (Sí/No, «No» solo con al menos un estudio informado).
- Lo de hoy (eco, RMN, TAC, peor hallazgo) no cambia.

**Aceptación:** se carga un EEGa con crisis eléctricas; el resumen dice «EEGa (dd/mm/aaaa): con crisis eléctricas».

### PED-28 · Convulsiones: tratamiento

**Cambio:** si «Convulsiones» = Sí, se despliegan:
- **Anticonvulsivante 1**, **2** y **3** (cada uno visible si el anterior está respondido): fenobarbital, levetiracetam, difenilhidantoína, lidocaína, benzodiacepina, otro (con texto si «otro»).
- **Anticonvulsivante que queda al corte/egreso** (D29): ninguno / uno o más de los usados (selección múltiple) / otro.
- Al pasar Convulsiones a No se podan y auditan.

**Aceptación:** con fenobarbital y levetiracetam, queda levetiracetam: el resumen dice «Convulsiones tratadas con fenobarbital y levetiracetam; queda con levetiracetam».

### PED-29 · Dilatación ventricular posthemorrágica, punciones y derivación

**Cambio (D30):**
- «Hidrocefalia posthemorrágica» se renombra **«Dilatación ventricular posthemorrágica»** (mismo dato; la columna de exportación conserva su nombre y el diccionario lo explica).
- Si Sí: **Punciones evacuadoras** (Sí/No → cantidad) y **Tratamiento**: sin dispositivo / reservorio / derivación ventrículo-externa / derivación ventrículo-subgaleal / derivación ventrículo-peritoneal (selección múltiple, porque un paciente puede pasar por más de uno).
- Migración: «Derivación ventrículo-peritoneal» y «Reservorio» se conservan; «Sin cirugía» → «sin dispositivo».

**Aceptación:** un prematuro con HIV III, dilatación, 3 punciones y derivación ventrículo-subgaleal muestra todo eso en el resumen; nada migrado cambia de valor.

### PED-30 · Resumen neurológico

**Cambio:** el punto de evolución neurológica de la epicrisis y del resumen de internación se arma con frases fijas, en este orden, **solo con lo registrado** (lo que no aplica no se escribe; lo no respondido dice «sin responder»):

1. Hipotermia terapéutica (PED-26).
2. Estudios electrofisiológicos y resultado (PED-27).
3. Convulsiones: fármacos y el que queda (PED-28).
4. Neuroimágenes y peor hallazgo (ya existe).
5. Hemorragia intracerebral (HIV, del peor hallazgo; ya existe).
6. Dilatación ventricular posthemorrágica, punciones y derivación (PED-29).

**Aceptación:** el paciente demo de asfixia perinatal tiene un párrafo neurológico con 1–4; un prematuro con HIV tiene 4–6; ninguno tiene frases sobre datos no cargados.

### PED-31 · Cabecera en Hospitalización y epicrisis

**Cambio:**
- La cabecera de color del paciente seleccionado suma **«Cambiar nivel de cuidados»** e **«Indicar aislamiento»** (o «Editar aislamiento»), los mismos diálogos de la ficha de ingreso (internados y con permiso de edición).
- Suma la **EG corregida** (D31): EG al nacer + días de vida, en formato `33+4` («EG corregida 33+4»). Se muestra solo en internados y mientras sea < 44 semanas. Sin EG o sin fecha de nacimiento: «EG corregida sin dato»; si la EG no tiene días, se cuenta desde +0 y se muestra «≈ 30+3». Va también en la cabecera de la ficha de ingreso; en la tarjeta de la cuna, no por ahora (falta espacio).
- El cálculo es del motor, puro y con tests (bordes: día 0, cambio de semana, EG sin días).

**Aceptación:** un 28+3 en su día 10 muestra «EG corregida 29+6»; cambiar de nivel desde Hospitalización queda en el recorrido y la auditoría igual que desde el ingreso.

### PED-32 · Fecha de corte del resumen (bug de la maqueta)

**Cambio:** en la maqueta, el «hoy» deja de ser `REF_DATE` fijo para los pacientes ingresados después de esa fecha: para ellos es la fecha real del equipo, nunca anterior al ingreso; los pacientes demo siguen al `REF_DATE`. Vale para el corte del resumen (valor inicial y máximo), los días de vida e internación, el cambio de nivel, el aislamiento y las fechas máximas de la recepción y del ingreso rápido.
- Revisar además la leyenda «incompleta»: con el corte bien elegido, solo debe decir «incompleta» la cronología que el médico no confirmó «completa al corte».
- El producto ya usa la fecha real; se agrega un test e2e que elige un corte distinto de hoy.

**Aceptación:** un paciente creado hoy (16/12) permite elegir cualquier fecha desde su ingreso hasta hoy y el resumen cambia con la fecha.

---

## 4. Choques con reglas del proyecto

- **Respiratorio sin soporte (PED-23):** sumar el bloque no puede escribir en la cronología respiratoria (dato único). La modalidad elegida solo arma el texto de la indicación.
- **Método de EG (PED-22):** «< 20 sem» no se traduce a «< 14» ni a «≥ 14»: sería inventar.
- **Resumen neurológico (PED-26 a PED-30):** prosa con frases fijas, nunca IA (ADR-001); la hipotermia «solo en asfixia» no se deduce: depende de lo que el médico respondió.
- **Indicaciones firmadas (PED-24):** el cambio de formato no reescribe documentos validados.
- **Podas (PED-26, PED-28, PED-29):** cada rama nueva se poda en el servidor y se audita (cero datos huérfanos).

---

## 5. Decisiones y pendientes

### Propuestas para aprobar

| # | Punto | Propuesta |
| :--- | :--- | :--- |
| D24 ✔ | EG «< 20 sem» ya cargada | Se conserva como «opción anterior», visible y exportable, no elegible en cargas nuevas. |
| D25 ✔ | Respiratorio sin modalidad | Selector VMI / VNI / CNAF / Naricera solo para la indicación; sin elección, línea pendiente «_____». |
| D26 ✔ | Numeración de bloques | **6.1 a 6.5** (elegido por el usuario el 16/12/2026), para que no choque con las secciones del ingreso; líneas con guion. |
| D27 | Detalle de hipotermia | Duración (completa / interrumpida + motivo) y recalentamiento (sin complicaciones / con convulsiones / con otras + detalle). |
| D28 | Resultado de EEG / EEGa / VideoEEG | Normal / Alterado sin crisis eléctricas / Con crisis eléctricas / Pendiente + observaciones. **A confirmar con el médico.** |
| D29 | «Qué fármaco queda» | Campo «Anticonvulsivante al corte/egreso» con los fármacos usados u «otro», o «ninguno». |
| D30 | Derivaciones | Selección múltiple: reservorio, ventrículo-externa, ventrículo-subgaleal, ventrículo-peritoneal. El mensaje repite «ventrículo-externa»; asumimos que la tercera es **ventrículo-peritoneal** (ya existe hoy). **A confirmar.** |
| D31 ✔ | EG corregida | EG al nacer + días de vida; formato `33+4`; solo internados y < 44 sem. |

### Pendientes del médico

| # | Qué falta | Mientras tanto |
| :--- | :--- | :--- |
| M1 | Excel / «planillas» de indicaciones (el audio 1 dice que las está armando). | Hoja provisoria (D23). |
| M8 | Texto de indicaciones al alta e Ictericia. | Texto de ejemplo «A confirmar». |
| M9 | El **archivo** con la corrección del módulo «+ Respiratorio». | Se aplican guiones y 5.º ítem (PED-24); el texto de los bloques no cambia. |

---

### Precisiones del corte 3 en la maqueta (22/12/2026)

- **Un EEG no abre la dilatación ventricular:** la pregunta sigue pidiendo una ecografía, RMN o TAC (D20).
- **«Anticonvulsivante que queda»** ofrece la lista completa. Si se marca uno que no figura entre los usados, la pantalla avisa y no lo corrige.
- **Frase con «Sí»:** hipotermia y convulsiones se escriben con su frase cuando la respuesta es «Sí»; un «No» o «Sin responder» sigue en la línea de Apneas, para no perder el dato.
- **Preguntas nuevas para el médico:** ¿hace falta «En curso» en la duración de la hipotermia (hoy un bebé en tratamiento queda «sin responder»)? ¿Y «Sin tratamiento» en el anticonvulsivante 1, para convulsiones que no se medicaron?

## 6. Cortes de entrega

| Corte | Contenido | Depende de |
| :--- | :--- | :--- |
| 1 | PED-32 (fecha de corte), PED-31 (cabecera), PED-22 (método de EG), PED-25 (suplementos) | D24, D31 |
| 2 | PED-23 (respiratorio sin habilitación), PED-24 (guiones y 5.º ítem) | D25, D26; M9 para el texto |
| 3 | PED-26 a PED-30 (neurología: hipotermia, electrofisiología, convulsiones, dilatación ventricular, resumen) | D27–D30 |

El producto se pone al día con cada corte validado, en tareas de `odd/tasks/`, con migración probada sobre datos preexistentes (método de EG, tratamiento de la hidrocefalia) y contraste contra la maqueta (`tests/contrast`).
