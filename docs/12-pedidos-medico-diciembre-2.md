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
- Cada diagnóstico: **sistema** (la pestaña), **fecha**, **diagnóstico** y **observaciones**. El diagnóstico se elige con el mismo buscador del ingreso (SNOMED CT · CIE-10), con texto libre si no está en el catálogo (**D10**).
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
- **iNO (óxido nítrico inhalado)** se agrega como **terapia asociada** a VMC/VAFO (**D8**): casilla «Con iNO» y dosis en ppm, visibles solo en esas modalidades, porque se administra junto con la ventilación y así no corta los días de VM. Se descartó el recuadro de modalidad propio, que el médico había pedido «antes de ECMO»; si al validar la maqueta insiste en esa forma, los días de iNO contarían también como días de VM.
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
| Tratamiento del ductus | según **D9** (droga, número de ciclo; cierre invasivo) | si ductus = Sí |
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

1. **Grupo y factor** (según **D11**: del RN y de la madre; si el materno ya se carga en otro lado se muestra leído, «tomado de …») y **Coombs directo**.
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

> **Cambió el 29/12/2026 en la maqueta** ([docs/16](./16-epicrisis-concisa-e-indicaciones-al-alta.md), PED-57): la epicrisis lleva solo lo positivo, los apartados se numeran corridos y el ingreso se copia sin lo que quedó sin dato. El producto sigue como dice acá.

**Hoy:** el punto 3 es telegráfico («Motivo de ingreso: X. Otros diagnósticos: …»); el punto 11 lista los diagnósticos de egreso o, si no hay, los de ingreso.

**Cambio:**
- **Punto 3 · Motivo de ingreso y evolución inicial:**
  - Si el paciente tiene **ingreso validado**, se copia su texto de las secciones 1 a 5 (antecedentes maternos, parto y recepción, anamnesis, examen físico, diagnósticos de ingreso), **sin** la sección 6 de indicaciones. Es exactamente lo que el médico escribió y firmó.
  - Si no hay ingreso validado, se arma un párrafo con **frases fijas** a partir de los datos («Paciente de sexo femenino que nace por cesárea de urgencia a las 28+3 semanas, con peso de 1.120 g; requiere reanimación en sala de partos con VPP…»). Son plantillas de texto deterministas, no IA (ADR-001); lo no registrado dice «sin responder».
- **Punto 11 · Diagnósticos:** diagnósticos de egreso (o de ingreso) **más** todos los agregados con **MEC-A**, agrupados por sistema y sin repetidos.

**Aceptación:** la epicrisis de un paciente con ingreso validado tiene en el punto 3 el mismo texto del ingreso sin «6. INDICACIONES»; la de un paciente sin ingreso validado tiene un párrafo narrativo sin datos inventados; el punto 11 incluye los diagnósticos agregados en Respiratorio y Neurológico.

### PED-18 · Plantilla de indicaciones generales al alta

> **Ampliado el 29/12/2026 en la maqueta** ([docs/16](./16-epicrisis-concisa-e-indicaciones-al-alta.md), PED-58): botón «Indicaciones al alta» con la plantilla y una hoja para entregar. El producto sigue como dice acá.

**Hoy:** el punto 12 toma medicación e indicaciones escritas a mano en el egreso.

**Cambio:** un tipo nuevo de plantilla **«Indicaciones al alta»** en Configuración, que precarga las indicaciones del egreso y sigue siendo editable. Hasta que llegue el texto del médico, lleva un ejemplo con «A confirmar».

**Aceptación:** al cargar el egreso, «Usar plantilla» completa las indicaciones; editar la plantilla en Configuración no cambia epicrisis ya validadas.

### PED-19 · Resumen de internación sin alta

**Hoy:** solo existe la epicrisis, asociada al egreso.

**Cambio:**
- En la pestaña «Epicrisis y egreso», el botón **«Descargar resumen de internación»**, disponible para pacientes internados.
- Documento **«Resumen de internación»** con fecha de corte (hoy por defecto, editable): datos del paciente, antecedentes, punto 3 narrativo (**PED-17**), evolución por sistema al corte y diagnósticos (**MEC-A**). **No** incluye condición al egreso ni indicaciones al alta. Leyenda: «Paciente internado al dd/mm/aaaa. Este resumen no constituye epicrisis ni alta».
- Descarga en PDF (y Word, según **D12**). Sin circuito de validación (**D13**); cada emisión queda registrada (auditoría: quién, cuándo, fecha de corte).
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

## 5. Decisiones y pendientes

Las propuestas para los puntos ambiguos (D8–D13) fueron **aprobadas por el usuario el 10/12/2026**. Se implementan así en la maqueta, sin la etiqueta «A confirmar», y el médico las valida al recorrerla. Quedan dos pendientes que dependen de material del médico.

### Decisiones aprobadas

| # | Punto | Decisión |
| :--- | :--- | :--- |
| D8 | **iNO** (PED-10) | Terapia asociada a VMC/VAFO: «Con iNO» + dosis en ppm. No es una modalidad propia. |
| D9 | **Ciclos de ductus** (PED-11) | Cada evento registra droga (ibuprofeno / paracetamol / indometacina) y número de ciclo; cierre invasivo aparte. |
| D10 | **Diagnósticos manuales** (MEC-A) | Catálogo SNOMED CT / CIE-10, con opción de texto libre cuando no esté en el catálogo. |
| D11 | **Grupo sanguíneo** (PED-15) | Del RN y de la madre; el materno se muestra leído si ya se registra en otra sección (dato único). |
| D12 | **Formato de descarga** (PED-19, PED-20) | PDF y Word (.docx). |
| D13 | **Resumen sin alta** (PED-19) | Descargable directo, con auditoría (quién, cuándo, fecha de corte), sin circuito de validación. |

### Propuestas del corte 3 (MEC-B)

Resuelven lo que la spec deja abierto al pasar de preguntas a eventos sin inventar ni perder datos. Se implementan así en la maqueta y el médico las valida al recorrerla.

| # | Punto | Propuesta |
| :--- | :--- | :--- |
| D14 | **«No» (u otra respuesta distinta de «Sí») de las preguntas viejas** | Se conserva como dato anterior, leído en la pestaña, y alimenta solo su derivada (p. ej. «Hipoglucemia = No» → «hipoglucemia alguna vez: No» mientras no haya eventos). No marca la cronología como completa ni crea eventos. |
| D15 | **Eventos migrados sin fecha** | Quedan sin fecha («sin responder») con un aviso «Ir al registro». Al editarlos la fecha no es obligatoria; en eventos nuevos sí. Van al final del orden por día. |
| D16 | **Cardiopatía congénita** (PED-11) | Se registra una vez por paciente, en la pestaña, arriba de la cronología, en vez de dentro del primer evento: mismo dato visible, sin moverlo entre eventos ni perderlo al borrar uno. |
| D17 | **Ciclos de ductus** (PED-11, D9) | Se cuentan los ciclos distintos con número (droga + n.º). Un tratamiento migrado sin número no se cuenta como ciclo: se informa «tratamiento farmacológico sin n.º de ciclo». Las opciones viejas «No» y «Otro» se conservan («No» = «Ninguno»; «Otro» solo si ya estaba cargado). |
| D18 | **Peor hallazgo** (PED-14) | Ecografía: el mayor grado de HIV registrado; LPV e hidrocefalia, aparte («alguna vez»). RMN: Hemorragia parenquimatosa > LMPV quística > LMPV focal > Otra lesión > Sin hallazgos. «Pendiente» no cuenta como hallazgo. HIV y HIV grave se calculan sobre todos los estudios. |
| D19 | **Días con DVA** (PED-11) | No se calculan: los eventos registran el momento, no el inicio y el fin. Se informa «requirió DVA» y cuáles. Queda pendiente si el médico quiere inicio y fin. |
| D20 | **Hidrocefalia sin estudios** (PED-14) | Se pregunta solo con al menos un estudio de neuroimagen. Si se borra el último, la respuesta se descarta con auditoría (cero datos huérfanos). |
| D21 | **Diagnósticos metabólicos** (PED-16, MEC-A) | Quinto sistema de «Agregar diagnóstico», en la pestaña Metabólico. |
| D22 | **Auditoría de la migración** (§4) | En la maqueta la migración corre en memoria al abrir y queda guardada con el primer cambio; no deja asiento. En el producto es una migración de base que se corre una vez y deja la procedencia en los datos, sin asiento de auditoría (revisada y aprobada el 10/12/2026, ver abajo). |

**D22 · revisión en el producto (aprobada el 10/12/2026).**
La auditoría es una cadena con hash que calcula la aplicación (`src/server/audit/audit.ts`). Una migración SQL no puede escribir asientos válidos en esa cadena, y sin producción todavía no hay datos reales para convertir. Por eso la migración `20261210130000_cronologias_mec_b` deja la procedencia en los datos, sin asiento de auditoría, igual que la migración del corte 1:

- cada evento convertido lleva `migrated: "Sí"`, que el servidor conserva al editarlo;
- las respuestas que no pasan a evento («No», «Desconocido»…) quedan tal cual en la sección `_prior`, que ninguna pantalla edita;
- la hidrocefalia que quede sin estudios se descarta y se audita en el próximo guardado (D20).

Se descartó la alternativa de un paso de migración en TypeScript que escribiera un asiento por pregunta convertida: era más código y había que correrlo aparte del `prisma migrate deploy`.

**D23 · Hoja de indicaciones provisoria (PED-21, aprobada el 10/12/2026).**
Sin los Excel (M1), el usuario pidió una hoja imprimible provisoria («Hoja provisoria»). Se rehace cuando llegue el modelo del servicio. M1 sigue abierto y PED-21 no se da por cerrado.

- **Contenido:** la sección «6. INDICACIONES DE INGRESO» del documento de ingreso, copiada tal cual (dato único). No se interpreta en drogas o bloques, no se reordena y no se calcula nada. «Sugerencias automáticas (revisar)» conserva su rótulo.
- **Encabezado:** «Formato provisorio · A confirmar», datos del paciente que ya imprimen los otros documentos y el origen con su fecha: «Tomado del ingreso firmado el … por …» o «Tomado del borrador del ingreso, sin validar». Así, días después, no se lee como la indicación del día.
- **Borrador:** se puede descargar, como el ingreso (PED-20), con «BORRADOR · SIN VALIDAR» en el encabezado y «borrador» en el nombre del archivo. Los `_____` sin completar se imprimen tal cual. El usuario lo confirmó el 10/12/2026 («También borrador»).
- **Sin sección 6:** si no hay documento de ingreso o el título «6. INDICACIONES» ya no está, la hoja no se arma y lo dice. Nunca se rearma desde las plantillas.
- **Formato y auditoría:** PDF o Word, auditado como las otras descargas (quién, cuándo, formato y origen). No guarda nada más.

### Pendientes del médico

| # | Qué falta | Qué cambia | Mientras tanto |
| :--- | :--- | :--- | :--- |
| M1 | Los **dos Excel** de indicaciones (actual y propuesto). | Define si PED-21 es una plantilla de impresión o un módulo de indicaciones diarias. | Hoja provisoria con las indicaciones del ingreso (D23). |
| M8 | Texto de la **plantilla de indicaciones al alta** y de **Ictericia**. | Contenido de PED-18 y del complemento Ictericia. | Texto de ejemplo «A confirmar». |

---

## 6. Cortes de entrega

En la maqueta primero; cada corte se puede validar por separado con el médico.

| Corte | Contenido | Depende de |
| :--- | :--- | :--- |
| 1 | PED-08 (plantillas), PED-09 (protocolo), PED-13 (nutrición), PED-10 (respiratorio), PED-15 (hematología) | D8, D11 |
| 2 | MEC-A + PED-12 + diagnósticos en Respiratorio, Cardio y Neuro + punto 11 de PED-17 | D10 |
| 3 | MEC-B: PED-11 (cardio), PED-14 (neuroimagen), PED-16 (metabólico), con migraciones y exportación | D9 |
| 4 | PED-17 punto 3, PED-18, PED-19, PED-20 | D12, D13; M8 para el texto de alta |
| 5 | PED-21: hoja provisoria (D23); la definitiva, con el Excel | M1 (para la definitiva) |

El producto se pone al día con cada corte validado, en tareas de `odd/tasks/` con migración probada sobre datos preexistentes y contraste contra la maqueta (`tests/contrast`).
