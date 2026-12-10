# 12 · Pedidos del médico, segunda tanda (10/12/2026)

Devolución escrita del jefe de Neonatología después de recorrer la maqueta, más dos documentos adjuntos. Sigue el formato de [11 · Pedidos de diciembre](./11-pedidos-medico-diciembre.md): **qué pidió**, **qué hay hoy** y **qué hay que cambiar**, con criterios de aceptación observables. Los identificadores siguen la numeración anterior (`PED-08` en adelante).

Como en la tanda anterior, todo cambio entra **primero en la maqueta** (`maqueta/`) para que el médico lo valide; el producto (`src/`) se actualiza después, en otra tarea.

---

## 1. Qué mandó

**Texto del médico (resumen fiel):**

- El sistema genera las indicaciones que quedan en la historia clínica, pero el hospital usa un **Excel institucional** que se imprime para **enfermería y farmacia**. Propone que el sistema genere también esa versión imprimible y ofrece mandar el Excel actual y el que pretende dejar.
- Dos opciones nuevas: **descargar el ingreso médico** (Word o PDF, completo, con datos e indicaciones en texto) e **imprimir indicaciones** (versión enfermería y farmacia).
- Ajustes por pestaña de Hospitalización: Respiratorio, Cardiovascular, Infeccioso, Nutrición, Neurológico, Hematología y una nueva, Metabólico. Accesos y Procedimientos «están perfectos».
- Epicrisis: el punto 3 tiene que ser **narrativo** (replicar el ingreso sin indicaciones) y el punto 11 tiene que listar **todos los diagnósticos agregados a mano** en las pestañas.
- Va a mandar una **plantilla de indicaciones generales al alta** (editable).
- La pestaña de epicrisis necesita un **resumen descargable sin alta** (trámites de obra social, pedido de los padres).

**Adjuntos:**

| Documento | Qué es | Qué resuelve |
| :--- | :--- | :--- |
| `DocNeo_Plantillas_indicaciones_ingreso.docx` | Textos de los modelos de indicaciones de ingreso **UCI**, **UTI** y **cuidados básicos** (FEN, enfermería, farmacología, exámenes) y del **módulo respiratorio** por modalidad (VMI, VNI, CNAF, naricera de bajo flujo). | Cierra **D7** de la spec 11: reemplaza los textos «A confirmar». |
| `Protocolo clasificación de cuidados neonatales 2° borrador.docx` | Protocolo institucional (v0.2) de niveles IV–I (UCI, UTI 1, UTI 2, básico), criterios de ingreso, transferencia, alta y derivación. | Es el documento del enlace «Ver protocolo» de **PED-01**. No cambia la regla: el nivel lo elige el médico (ADR-001). |

---

## 2. Mecanismos comunes

Varios pedidos se resuelven con dos piezas que se construyen una sola vez.

### MEC-A · Diagnósticos por sistema («Agregar diagnóstico»)

- Cada pestaña de Hospitalización que lo pide (Respiratorio, Cardiovascular, Infeccioso, Neurológico; se habilita en todas las que tengan sentido clínico) muestra una lista **«Diagnósticos»** con el botón **«Agregar diagnóstico»**.
- Cada diagnóstico: **sistema** (la pestaña), **fecha**, **diagnóstico** y **observaciones**. El diagnóstico se elige con el mismo buscador del ingreso (SNOMED CT · CIE-10) o como texto libre, según **M4**.
- Se guarda como una cronología más (`clinical_events`, ADR-004), con auditoría al agregar, editar y quitar.
- Cada pestaña puede ofrecer **sugerencias** (atajos que precargan el diagnóstico); nunca se agregan solas.
- La epicrisis (**PED-17**) y la exportación los leen de este único registro (dato único).

**Aceptación:** en un paciente se agregan dos diagnósticos respiratorios y uno infeccioso; cada pestaña muestra solo los suyos; la epicrisis los lista agrupados por sistema; quitar uno queda en la auditoría y desaparece de la epicrisis.

### MEC-B · De preguntas únicas a eventos repetibles

- Hoy Cardiovascular y Neuroimagen son preguntas que se responden una sola vez («Ecocardiograma realizado», «Mayor compromiso en la ecografía»). El médico necesita **varios ecocardiogramas, varios ciclos de ductus y varias neuroimágenes**.
- Se convierten en **cronologías de eventos** con el mismo patrón que Respiratorio, Nutrición o IAAS: fecha, campos condicionales (`showIf`) y poda de ramas en el servidor.
- Lo que hoy es una respuesta única pasa a ser **derivado** de los eventos (por ejemplo «mayor compromiso» = el peor hallazgo registrado), calculado en el motor con tests.
- **Migración:** los datos ya cargados en las preguntas viejas se convierten en el **primer evento** con fecha «sin responder» si no la había; nada se inventa. Se prueba sobre datos preexistentes, como la migración de aislamiento.
- **Exportación:** las columnas derivadas que dependían de las preguntas viejas (cardiopatía, DAP y tratamiento, HIV y grado, LPV, hidrocefalia) se recalculan desde los eventos; el diccionario de datos explica la fórmula.

---

## 3. Especificaciones

### PED-08 · Plantillas de indicaciones de ingreso del servicio

**Hoy:** los modelos UCI, UTI y Básico y los complementos Respiratorio e Ictericia tienen texto de ejemplo con la etiqueta «A confirmar · texto pendiente del servicio».

**Cambio:**
- Los modelos **UCI**, **UTI** y **Básico** toman el texto del documento del médico, con sus cuatro bloques (FEN; cuidados de enfermería; indicaciones farmacológicas; exámenes, interconsultas y pendientes).
- El complemento **Respiratorio** agrega **solo el bloque de la modalidad actual** del paciente (VMI para VMC/VAFO; VNI para CPAP/NIPPV; CNAF; naricera para cánula de bajo flujo), tomada de la última modalidad de la cronología respiratoria o, si no hay, de la recepción.
- Los `___` quedan como campos pendientes del borrador (los detecta `pendingPlaceholders`) y las alternativas con `/` quedan como texto, para que el médico borre las que no correspondan.
- Las plantillas siguen siendo editables en Configuración y pierden la etiqueta «A confirmar». Ictericia sigue «A confirmar» hasta que mande su texto.

**Aceptación:** un paciente en UCI con VMC genera «Modelo UCI + Respiratorio» con el bloque VMI y sin los de VNI/CNAF; un paciente en UTI 2 con CNAF genera el bloque CNAF; los `___` aparecen como pendientes antes de validar.

### PED-09 · Protocolo de categorización

**Hoy:** el enlace «Ver protocolo» aparece si hay un protocolo cargado en Configuración.

**Cambio:** se carga el protocolo v0.2 como documento de la institución (en la maqueta, un PDF de ejemplo generado desde el borrador, marcado «Borrador v0.2 · sujeto a aprobación»). No se agrega ninguna clasificación automática.

**Aceptación:** «Ver protocolo» abre el documento desde el ingreso rápido y desde «Cambiar nivel de cuidados»; ningún flujo sugiere un nivel.

### PED-10 · Respiratorio: sin BiPAP, con iNO, con diagnósticos

**Hoy:** las modalidades incluyen BiPAP; no hay óxido nítrico inhalado.

**Cambio:**
- **BiPAP** sale de las opciones para cargar. Los eventos viejos con BiPAP se siguen mostrando como «BiPAP (modalidad discontinuada)» y siguen sumando a días de VNI.
- **iNO (óxido nítrico inhalado)** se agrega antes de ECMO. Forma según **M2**:
  - *Opción recomendada:* iNO como **terapia asociada** a VMC/VAFO (casilla «Con iNO» y dosis en ppm, visibles solo en esas modalidades), porque se administra junto con la ventilación y así no corta los días de VM.
  - *Opción literal:* iNO como un recuadro más de modalidad; en ese caso los días de iNO cuentan también como días de VM.
- Derivada nueva: **días de iNO**, en el resumen, la epicrisis y la exportación.
- «Agregar diagnóstico» respiratorio (**MEC-A**), con sugerencias: DBP por otros criterios, hipertensión pulmonar persistente, síndrome de aspiración de meconio, taquipnea transitoria, neumonía congénita, hipoplasia pulmonar, hernia diafragmática.

**Aceptación:** no se puede elegir BiPAP en un evento nuevo; un paciente demo con BiPAP histórico conserva sus días de VNI; un paciente con 3 días de iNO muestra «iNO 3 d» en resumen, epicrisis y exportación.

### PED-11 · Cardiovascular: eventos y diagnósticos

**Hoy:** sección única «Ecocardiograma y ductus» (eco sí/no, cardiopatía congénita, DAP, tratamiento farmacológico, cierre invasivo).

**Cambio (MEC-B):** cronología **«Evaluación cardiovascular»** con «Agregar evento». Cada evento:

| Campo | Tipo | Se muestra |
| :--- | :--- | :--- |
| Fecha | fecha | siempre |
| Ecocardiograma | sí/no | siempre |
| Cardiopatía congénita | sí/no + detalle | **solo en el primer evento** del paciente |
| Ductus arterioso persistente | sí/no | siempre |
| Tratamiento del ductus | según **M3** (droga, número de ciclo; cierre invasivo) | si ductus = Sí |
| Alteración de la función ventricular | sí/no | siempre |
| HTP (hipertensión pulmonar) | sí/no | siempre |
| Requiere DVA (drogas vasoactivas) | sí/no + cuáles | siempre |
| Observaciones | texto | siempre |

- «Primer evento» = el de fecha más antigua. Si se carga un evento anterior a uno que ya tiene la respuesta de cardiopatía, el dato **se mueve** al nuevo primero (no se pierde ni se duplica) y queda auditado.
- Derivadas: ecocardiogramas realizados, DAP alguna vez, **cantidad de ciclos de tratamiento**, cierre invasivo, HTP alguna vez, días con DVA si se registra inicio y fin.
- «Agregar diagnóstico» cardiovascular (**MEC-A**).
- Migración: la sección vieja pasa a ser el primer evento.

**Aceptación:** un prematuro con dos ciclos de tratamiento del ductus y tres ecocardiogramas muestra los tres eventos y «2 ciclos» en la epicrisis y la exportación; «Cardiopatía congénita» no aparece en el segundo evento; un paciente cargado con la sección vieja conserva sus respuestas como primer evento.

### PED-12 · Infeccioso: diagnósticos manuales

**Hoy:** sepsis precoz, IAAS (cronología), colonización y transmisión vertical atada a las serologías maternas.

**Cambio:** «Agregar diagnóstico» infeccioso **siempre visible** (**MEC-A**), con sugerencias: CMV congénito, Chagas congénito, toxoplasmosis congénita, sífilis congénita, rubéola congénita, herpes neonatal, infección por VIH. Lo que ya existe no cambia.

**Aceptación:** se puede consignar «Toxoplasmosis congénita» en un paciente con serologías maternas no reactivas; aparece en el punto 11 de la epicrisis bajo «Infeccioso».

### PED-13 · Nutrición: tipo de leche especial y probióticos

**Hoy:** «Fórmula especial» sin detalle; no hay evento de probióticos.

**Cambio:**
- Si el tipo de leche es «Fórmula especial», aparece **«Tipo de fórmula especial»**: hidrolizado parcial, hidrolizado extenso, fórmula aminoacídica. Se poda si se cambia la leche.
- Evento nuevo **«Inicio de probióticos»** (vía Suplementos) y su par «Suspensión de probióticos».
- Derivada: día de inicio de probióticos (exportación).

**Aceptación:** elegir «Fórmula especial» pide el subtipo y cambiar a leche materna lo descarta con auditoría; el evento de probióticos aparece en la cronología y en la exportación.

### PED-14 · Neurológico: neuroimagen por eventos y diagnósticos

**Hoy:** preguntas únicas de ecografía cerebral y resonancia («mayor compromiso»), hidrocefalia posthemorrágica; no hay tomografía.

**Cambio (MEC-B):** cronología **«Neuroimagen»** con «Agregar estudio». Cada estudio: fecha, **tipo** (ecografía cerebral, resonancia magnética, tomografía de cráneo), hallazgo (las mismas opciones de hoy para eco y RMN; texto para TAC) y observaciones.
- Derivadas: cantidad de estudios por tipo, **peor hallazgo** en ecografía (grado de HIV) y en RMN, LPV, hidrocefalia.
- Hidrocefalia posthemorrágica y su tratamiento se mantienen como preguntas, visibles si hay al menos un estudio.
- «Agregar diagnóstico» neurológico (**MEC-A**), con sugerencias: TEC, hemorragia extradural, subdural, subaracnoidea, intraventricular, hidrocefalia congénita, encefalopatía hipóxico-isquémica, malformación del SNC.
- Migración: eco y RMN de hoy pasan a ser un estudio de cada tipo.

**Aceptación:** un prematuro con cuatro ecografías (HIV grado II en la segunda) y una RMN muestra los cinco estudios y «HIV grado II» como peor hallazgo en la epicrisis y la exportación.

### PED-15 · Hematología: grupo sanguíneo, Coombs e hiperbilirrubinemia

**Hoy:** fototerapia sí/no, transfusión, hipoglucemia, trombocitopenia y Coombs en una sola sección; no hay grupo sanguíneo.

**Cambio:** la pestaña queda en este orden:

1. **Grupo y factor** (según **M5**: del RN, de la madre o ambos; si el materno ya se carga en otro lado se muestra leído, «tomado de …») y **Coombs directo**.
2. **Transfusiones** (cronología actual, sin cambios).
3. **Hiperbilirrubinemia** sí/no → si Sí:
   - Fototerapia sí/no → si Sí, **tipo**: simple o intensiva.
   - Exanguinotransfusión sí/no.
   - Gammaglobulina EV sí/no.
4. Trombocitopenia significativa.

- **Hipoglucemia** sale de esta pestaña y pasa a Metabólico (**PED-16**).
- Migración: «Fototerapia = Sí» de hoy → hiperbilirrubinemia Sí + fototerapia Sí, tipo sin responder. «Fototerapia = No» → fototerapia No, hiperbilirrubinemia **sin responder** (no se deduce).

**Aceptación:** la rama de hiperbilirrubinemia se poda y audita al pasarla a No; el paciente demo de ictericia muestra fototerapia intensiva; ningún dato migrado aparece como «No» si no lo era.

### PED-16 · Metabólico: pestaña nueva con eventos

**Hoy:** no existe; solo «Hipoglucemia» sí/no en Hematología.

**Cambio:** pestaña **«Metabólico»** entre Hematología y Accesos, con la cronología **«Alteraciones metabólicas»** y «Agregar evento». Cada evento: fecha, **alteración** y observaciones.

| Alteración | Preguntas adicionales |
| :--- | :--- |
| Hiponatremia / Hipernatremia | — |
| Hipocalcemia / Hipercalcemia | — |
| Hipofosfatemia / Hiperfosfatemia | — |
| Hipomagnesemia / Hipermagnesemia | — |
| **Hipoglucemia** | Requirió bolo EV de dextrosa (sí/no); aumento del flujo de glucosa (sí/no); glucagón (sí/no) |
| **Hiperglucemia** | Requirió insulina (sí/no) |

- Valor de laboratorio opcional (con unidad) para cada evento.
- Derivadas: hipoglucemia alguna vez, hipoglucemia que requirió tratamiento EV, hiperglucemia con insulina; recuento por alteración (exportación).
- «Agregar diagnóstico» metabólico (**MEC-A**).
- Migración: «Hipoglucemia = Sí» de hoy → un evento de hipoglucemia sin fecha y preguntas sin responder; «No» queda como dato de cobertura de la cronología.

**Aceptación:** al elegir «Hipoglucemia» aparecen las tres preguntas y al cambiar a «Hipernatremia» se podan con auditoría; el resumen de la pestaña y la exportación cuentan los eventos.

### PED-17 · Epicrisis: punto 3 narrativo y punto 11 con todos los diagnósticos

**Hoy:** el punto 3 es telegráfico («Motivo de ingreso: X. Otros diagnósticos: …»); el punto 11 lista los diagnósticos de egreso o, si no hay, los de ingreso.

**Cambio:**
- **Punto 3 · Motivo de ingreso y evolución inicial:**
  - Si el paciente tiene **ingreso validado**, se copia su texto de las secciones 1 a 5 (antecedentes maternos, parto y recepción, anamnesis, examen físico, diagnósticos de ingreso), **sin** la sección 6 de indicaciones. Es exactamente lo que el médico escribió y firmó.
  - Si no hay ingreso validado, se arma un párrafo con **frases fijas** a partir de los datos («Paciente de sexo femenino que nace por cesárea de urgencia a las 28+3 semanas, con peso de 1.120 g; requiere reanimación en sala de partos con VPP…»). Son plantillas de texto deterministas, no IA (ADR-001); lo no registrado dice «sin responder».
- **Punto 11 · Diagnósticos:** diagnósticos de egreso (o de ingreso) **más** todos los agregados con **MEC-A**, agrupados por sistema y sin repetidos.

**Aceptación:** la epicrisis de un paciente con ingreso validado tiene en el punto 3 el mismo texto del ingreso sin «6. INDICACIONES»; la de un paciente sin ingreso validado tiene un párrafo narrativo sin datos inventados; el punto 11 incluye los diagnósticos agregados en Respiratorio y Neurológico.

### PED-18 · Plantilla de indicaciones generales al alta

**Hoy:** el punto 12 toma medicación e indicaciones escritas a mano en el egreso.

**Cambio:** un tipo nuevo de plantilla **«Indicaciones al alta»** en Configuración, que precarga las indicaciones del egreso y sigue siendo editable. Hasta que llegue el texto del médico, lleva un ejemplo con «A confirmar».

**Aceptación:** al cargar el egreso, «Usar plantilla» completa las indicaciones; editar la plantilla en Configuración no cambia epicrisis ya validadas.

### PED-19 · Resumen de internación sin alta

**Hoy:** solo existe la epicrisis, asociada al egreso.

**Cambio:**
- En la pestaña «Epicrisis y egreso», el botón **«Descargar resumen de internación»**, disponible para pacientes internados.
- Documento **«Resumen de internación»** con fecha de corte (hoy por defecto, editable): datos del paciente, antecedentes, punto 3 narrativo (**PED-17**), evolución por sistema al corte y diagnósticos (**MEC-A**). **No** incluye condición al egreso ni indicaciones al alta. Leyenda: «Paciente internado al dd/mm/aaaa. Este resumen no constituye epicrisis ni alta».
- Descarga en PDF (y Word, según **M6**). Si requiere firma (**M7**), sigue el circuito de borrador → validación de los otros documentos; cada emisión queda registrada (auditoría: quién, cuándo, fecha de corte).
- No cambia el estado del paciente ni el borrador de epicrisis.

**Aceptación:** un paciente internado descarga el resumen sin que cambie su estado; el documento no tiene secciones de egreso; la descarga queda en la auditoría.

### PED-20 · Descargar el ingreso médico en Word o PDF

**Hoy:** el documento de ingreso se descarga en **PDF** (Gotenberg) desde el panel del borrador.

**Cambio:**
- Botón **«Descargar ingreso»** con dos formatos: PDF (ya existe) y **Word (.docx)**, generado desde el mismo texto del documento, con todos los datos y las indicaciones.
- Si el ingreso está en borrador, el nombre del archivo y el encabezado dicen «borrador».
- Un ingreso validado se descarga tal cual; la descarga no lo modifica.

**Aceptación:** el .docx abre en Word con las mismas secciones y el mismo texto que el PDF; la descarga queda en la auditoría.

### PED-21 · Indicaciones imprimibles para enfermería y farmacia

**Hoy:** las indicaciones son **texto libre** (plantilla editable) dentro del documento de ingreso; el hospital las vuelve a escribir en un Excel institucional para imprimir.

**Cambio:** el sistema genera la hoja de indicaciones imprimible con el formato del Excel del servicio. **El diseño queda bloqueado hasta recibir los dos Excel (M1).** El alcance depende de lo que traigan:

| Si el Excel es… | Alcance |
| :--- | :--- |
| Un formato de impresión del texto (encabezado, datos del paciente, bloques) | Plantilla de impresión que toma el texto de las indicaciones. Chico. |
| Una grilla estructurada (droga, dosis mg/kg, dosis calculada, vía, frecuencia, dilución, infusiones, horarios) | **Módulo nuevo de indicaciones estructuradas**, probablemente **diarias** y no solo de ingreso, con cálculo de dosis por peso (motor puro, con tests) y validación de rangos. Grande; requiere spec propia. |

**Aceptación (se completa con el Excel):** la hoja impresa contiene los mismos campos y el mismo orden que el modelo nuevo del servicio, con datos del paciente tomados de la ficha.

---

## 4. Choques con reglas del proyecto

- **Narrativa de la epicrisis (PED-17):** «que no sea tan telegráfico» no autoriza generar prosa con IA (ADR-001). Se resuelve copiando el ingreso validado o con frases fijas; ninguna frase afirma algo que no esté registrado.
- **Dato único (PED-15):** si el grupo sanguíneo materno ya se registra en el ingreso o en serologías, en Hematología se muestra leído, no se vuelve a cargar.
- **Migraciones (MEC-B, PED-15, PED-16):** pasar de preguntas a eventos no puede convertir un vacío en «No» ni inventar fechas. Cada migración se prueba sobre datos preexistentes y se audita.
- **Indicaciones estructuradas (PED-21):** si se calculan dosis, son fórmulas publicadas con tests contra casos de referencia, y el texto validado sigue siendo inmutable (enmienda con versión nueva).

---

## 5. Preguntas para el médico

| # | Pregunta | Qué cambia con la respuesta | Mientras tanto |
| :--- | :--- | :--- | :--- |
| M1 | Mandar los **dos Excel** de indicaciones (actual y propuesto). | Define si PED-21 es una plantilla de impresión o un módulo de indicaciones diarias. | PED-21 bloqueado. |
| M2 | **iNO:** ¿recuadro de modalidad o «con iNO + ppm» dentro de la ventilación? | Cómo se cuentan días de VM y de iNO. | Maqueta con la opción recomendada (terapia asociada), marcada «A confirmar». |
| M3 | **Ciclos de ductus:** ¿droga (ibuprofeno / paracetamol / indometacina) y número de ciclo, o solo tratamiento sí/no? | Campos del evento cardiovascular y derivada de ciclos. | Droga + número de ciclo, «A confirmar». |
| M4 | **Diagnósticos manuales:** ¿catálogo SNOMED CT / CIE-10 o texto libre? | Si sirven para estadística y exportación codificada. | Catálogo con opción de texto libre. |
| M5 | **Grupo sanguíneo:** ¿del RN, de la madre o ambos? | Campos de Hematología y si se toma de otra sección. | Ambos, el materno leído si ya existe. |
| M6 | **Word:** ¿lo necesita o alcanza con PDF? | Si se suma la generación .docx (PED-19, PED-20). | Se diseña con ambos. |
| M7 | **Resumen sin alta:** ¿tiene que ir firmado/validado para la obra social? | Si PED-19 sigue el circuito de validación o es un descargable directo. | Descargable con auditoría, sin validación. |
| M8 | Texto de la **plantilla de indicaciones al alta** y de **Ictericia**. | Contenido de PED-18 y del complemento Ictericia. | Texto de ejemplo «A confirmar». |

---

## 6. Cortes de entrega

En la maqueta primero; cada corte se puede validar por separado con el médico.

| Corte | Contenido | Depende de |
| :--- | :--- | :--- |
| 1 | PED-08 (plantillas), PED-09 (protocolo), PED-13 (nutrición), PED-10 sin iNO definitivo, PED-15 (hematología) | M2 y M5 con valores provisorios |
| 2 | MEC-A + PED-12 + diagnósticos en Respiratorio, Cardio y Neuro + punto 11 de PED-17 | M4 provisorio |
| 3 | MEC-B: PED-11 (cardio), PED-14 (neuroimagen), PED-16 (metabólico), con migraciones y exportación | M3 provisorio |
| 4 | PED-17 punto 3, PED-18, PED-19, PED-20 | M6, M7, M8 |
| 5 | PED-21 | M1 (bloqueante) |

El producto se pone al día con cada corte validado, en tareas de `odd/tasks/` con migración probada sobre datos preexistentes y contraste contra la maqueta (`tests/contrast`).
