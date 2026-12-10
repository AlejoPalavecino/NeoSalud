# Feature: Maqueta · Pedidos del médico, segunda tanda

- **Spec:** docs/12-pedidos-medico-diciembre-2.md
- **Design:** #diseno-tecnico
- **Approval:** approved

Devolución del 10/12/2026. El usuario aprobó D8–D13 el mismo día y pidió arrancar por el corte 1 en la maqueta.

## Diseno tecnico

- Solo `maqueta/` y su guía; el producto (`src/`) es una tarea posterior.
- Rama `claude/maqueta-pedidos-diciembre-2`, sale de `claude/spec-pedidos-diciembre-2` (PR #7). Un commit por tarea; sin merge a `main` (publica Pages).
- **Contraste en rojo a propósito**, como en la tanda anterior: `tests/contrast/*` compara la maqueta con el producto y falla en lo que cambie hasta que el producto se ponga al día en otra rama.
- Estado guardado: las migraciones van en `prepareState` / `migrateLegacyAnswers` y nunca crean respuestas.
- **Pages es público:** el protocolo del servicio (borrador con nombres) no se publica entero en la maqueta; «Ver protocolo» muestra la síntesis operativa de niveles sin datos institucionales, y el enlace configurable sigue igual.
- Plantillas: los `___` del documento del médico pasan a `_____` (el marcador de pendiente del borrador). Las líneas que terminan en «:» y empiezan con mayúscula de bloque son **encabezados** sin número; las indicaciones se numeran seguidas en toda la sección 6.
- Respiratorio: el complemento «Respiratorio» suma el **bloque de la modalidad actual** (plantillas `kind: "resp-block"` con sus modalidades, editables en Configuración). Sin bloque para la modalidad (p. ej. oxígeno libre), una línea pendiente «Soporte respiratorio (…): _____».

## Tasks

### TASK-001 — Plantillas del servicio y protocolo (PED-08, PED-09)
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Modelos UCI, UTI y Básico con el texto del médico y sin «ejemplo»; Respiratorio suma solo el bloque de la modalidad actual (UCI + VMC → VMI; UTI 2 + CNAF → CNAF); los `_____` aparecen como pendientes; estado guardado con textos de ejemplo sin editar pasa a los nuevos y los editados se conservan; «Ver protocolo» abre la síntesis de niveles.
- **Evidence:** Navegador (localhost:5180). Motor sobre la demo: UCI + VMC → «Modelo UCI + Respiratorio» con el bloque «Soporte respiratorio · VMI» y sin VNI/CNAF; UTI 2 + CNAF → bloque CNAF; UTI 2 + oxígeno libre → «Soporte respiratorio (oxígeno libre / halo): _____». Thiago Fernández (UTI 1) regenerado: «6. INDICACIONES DE INGRESO · Modelo UTI», encabezados sin número e indicaciones 1–20 seguidas. Migración con estado guardado armado a mano: UCI y Básico con texto de ejemplo sin editar → texto del servicio (Básico sigue inactivo), UTI editado y plantilla propia conservados, cuatro bloques respiratorios agregados después de «Respiratorio». «Cambiar nivel de cuidados» → «Ver protocolo» despliega la síntesis de 4 niveles sin perder el formulario. El control de firma pasa a «Sin espacios _____ por completar» (examen físico e indicaciones). Consola sin errores; `verificar-calculadoras.js` verde. Contraste: `tests/contrast/drafts.test.ts` 30 rojos a propósito (texto de plantillas); resto verde (242/272).
- **Blocker:** none
- **Para el producto:** `src/server/clinical/documents.ts` y `tests/integration/documents.test.ts` siguen con «Sin espacios _____ en el examen físico».

### TASK-002 — Respiratorio sin BiPAP y con iNO (PED-10, D8)
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** BiPAP no se elige en eventos nuevos pero los viejos se leen y suman VNI; «Con iNO» y ppm solo en VMC/VAFO, podados al cambiar de modalidad; días de iNO en resumen, epicrisis y exportación.
- **Evidence:** Navegador (localhost:5180). «Agregar cambio» ofrece 9 modalidades sin BiPAP; un cambio guardado con BiPAP abre con la tarjeta «BiPAP (discontinuada)» marcada. VMC → aparece «Óxido nítrico inhalado (iNO)»; «Sí» → «Dosis de iNO (ppm)»; CPAP → ambos se ocultan (al guardar se descartan, regla existente de la línea de tiempo). Motor con BiPAP 0–5, VMC + iNO 20 ppm 5–8, VAFO + iNO 8–10: VNI 5 d, VMC 3 d, VAFO 2 d, iNO 5 d; la epicrisis dice «· iNO 5 d» y «día 5: VMC, FiO2 40%, con iNO 20 ppm». Exportación: columna `dias_ino` (con cronología incompleta, «SD» como las demás columnas de días). Demo: Agustina Medina (asfixia, VMC) con iNO 20 ppm; los demás eventos de VMC/VAFO de la demo dicen iNO «No». Consola sin errores. Commit junto con TASK-003 (mismos archivos).
- **Blocker:** none

### TASK-003 — Nutrición: fórmula especial y probióticos (PED-13)
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** «Fórmula especial» pide el subtipo (hidrolizado parcial / extenso / aminoacídica) y se poda al cambiar de leche; eventos de inicio y suspensión de probióticos; día de inicio en la exportación.
- **Evidence:** Navegador: «Inicio de alimentación enteral» + «Fórmula especial» muestra «Tipo de fórmula especial» con las tres opciones; al pasar a «Calostro / leche materna» el campo desaparece. La lista de eventos suma «Inicio de probióticos» y «Suspensión de probióticos» (vía Suplementos). Guardar «Inicio de probióticos» en Agustina Medina → resumen «Probióticos: día 1» y auditoría «Alta en Línea de tiempo nutricional». Exportación: columna `dia_inicio_probioticos`; la epicrisis nombra los probióticos solo si hay registro. `verificar-calculadoras.js` verde. Contraste en rojo a propósito: 63/272 (`drafts` 30, `hospitalization` 30 por los totales con iNO, `export-table` 2 por las columnas nuevas, `timeline-view` 1 por las modalidades).
- **Blocker:** none

### TASK-004 — Hematología: grupo sanguíneo, Coombs e hiperbilirrubinemia (PED-15, D11)
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Orden grupo y factor (RN y madre) + Coombs, transfusiones, hiperbilirrubinemia con fototerapia (simple / intensiva), exanguinotransfusión y gammaglobulina; ramas podadas; migración de «Fototerapia» sin inventar hiperbilirrubinemia. La hipoglucemia sigue acá hasta el corte 3 (pestaña Metabólico).
- **Evidence:** Navegador (localhost:5180). Guadalupe Herrera → pestaña Hematología en orden: «Grupo sanguíneo y Coombs» (RN, madre, Coombs), «Transfusiones» con la tabla de episodios justo debajo (paneles con `after`), «Hiperbilirrubinemia» (fototerapia → tipo; exanguinotransfusión; gammaglobulina EV), «Otras alteraciones» (trombocitopenia, hipoglucemia). Pasar «Hiperbilirrubinemia» a «No» → auditoría «Descarte de rama «Hiperbilirrubinemia»» con los 4 subcampos. Migración con estado escrito desde otra página del mismo origen (la app pisa `localStorage` al recargar): Alma Ríos con fototerapia «Sí» → hiperbilirrubinemia «Sí», 5 pendientes en la pestaña (grupos, tipo, exanguino, gammaglobulina); Mateo Cabrera con fototerapia «No» → hiperbilirrubinemia sin responder y la fototerapia oculta. No hay grupo sanguíneo en otra sección: el materno se carga acá (dato único, D11). Demo con grupos ficticios deterministas por paciente. Guía de la maqueta actualizada (§3.2 y §3.4). Consola sin errores; `verificar-calculadoras.js` verde. Contraste en rojo a propósito: 93/272 (`drafts` 30, `hospitalization` 30, `hospitalization-tabs` 30 por las secciones nuevas, `export-table` 2, `timeline-view` 1).
- **Blocker:** none

### TASK-005 — Diagnósticos por sistema en Respiratorio, Cardio, Infeccioso y Neuro (MEC-A, PED-12, D10)

- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Un solo registro `hosp.sysDiagnoses` (sistema fijado por la pestaña, fecha, diagnóstico, observaciones) con una vista «Diagnósticos» y «Agregar diagnóstico» en las cuatro pestañas, siempre visible. El diagnóstico se elige del catálogo (guarda el código) o queda como texto libre, y la tabla muestra cuál es cuál. Las sugerencias de cada pestaña solo precargan el editor (sin código inventado: las que no están en el catálogo van como texto libre). Alta, edición y baja auditadas con el nombre del diagnóstico. Cada pestaña muestra solo los suyos.
- **Evidence:** Navegador (localhost:5180). Las cuatro pestañas muestran «Diagnósticos · <sistema>» con «Agregar diagnóstico» y sugerencias (Respiratorio 7, Cardio 2, Infeccioso 7, Neuro 9). Mateo Cabrera: sugerencia «Aspiración neonatal de meconio» → el editor la precarga, el campo avisa «Del catálogo: CIE-10 P24.0 · SNOMED CT 206292002» y la sugerencia desaparece al guardarla; «Neumonía asociada a ventilación» escrita a mano → «Texto libre, sin código»; «Chagas congénito» en Infeccioso. Respiratorio muestra 2, Infeccioso 1, Neuro 0. Baja de la neumonía → auditoría «Baja en Diagnósticos · Respiratorio — Respiratorio · Neumonía asociada a ventilación (texto libre) · día 4 · eliminado»; altas auditadas con nombre y código. Demo ficticia: Agustina Medina (HTP P29.3, EHI P91.6 —repetido con el ingreso— y «Convulsiones neonatales» libre) y Julieta Herrera (sífilis congénita A50.9). Ningún código inventado: las sugerencias fuera del catálogo van como texto libre. Corrección posterior, probada con clic y teclado reales: redibujar el formulario al salir del campo «Diagnóstico» se comía el primer clic en «Guardar»; ahora el aviso de catálogo / texto libre se actualiza mientras se escribe, «Guardar» funciona con un clic y Tab pasa a «Observaciones». Editar la DAP de Juan Cruz Martínez a «Ductus con repercusión, a definir» → pierde el código, sigue en Cardiovascular y deja «Edición en Diagnósticos · Cardiovascular» con el nombre. Un diagnóstico de solo espacios no se guarda («Falta completar: Diagnóstico»). El título del formulario nombra el sistema. Decisión: el mismo diagnóstico en dos sistemas son dos registros y se listan en cada uno; «sin repetidos» se aplica dentro de un sistema y contra los diagnósticos de egreso. Consola sin errores; `verificar-calculadoras.js` verde; contraste 93/272 (sin cambios respecto de TASK-004).
- **Blocker:** none

### TASK-006 — Punto 11 de la epicrisis y exportación con los diagnósticos por sistema (PED-17 parcial)

- **State:** DONE
- **Depends on:** TASK-005
- **Owner:** orchestrator
- **Acceptance:** El punto 11 conserva los diagnósticos de egreso (o de ingreso) y suma debajo los de MEC-A agrupados por sistema, sin repetir un código ya listado ni un texto libre repetido. Agregar o quitar uno marca la epicrisis como desactualizada. La exportación suma una columna derivada con sistema y diagnóstico (sin observaciones, que son texto libre).
- **Evidence:** Navegador (localhost:5180), motor sobre la demo. Punto 11 de Agustina Medina: egreso P21.0 y P91.6, y debajo «Diagnósticos durante la internación, por sistema»: Respiratorio P29.3 y Neurológico «Convulsiones neonatales (texto libre)»; la EHI no se repite porque ya figura arriba por código. Mateo Cabrera, tras quitar la neumonía libre: solo P24.0 respiratorio y Chagas congénito infeccioso. Alma Ríos sin diagnósticos por sistema → punto 11 sin cambios. Juan Cruz Martínez: «Generar epicrisis» y luego un diagnóstico cardiovascular → banner «Epicrisis desfasada: cambió Diagnósticos por sistema…» (`epicrisisSnapshot.sysDiagnoses`). Exportación anonimizada: columna `diagnosticos_por_sistema` con sistema, diagnóstico y código o «texto libre», sin observaciones. Guía de la maqueta actualizada (§3.4). Consola sin errores; `verificar-calculadoras.js` verde; contraste 93/272 (sin cambios de conteo).
- **Blocker:** none

### TASK-007 — Metabólico: pestaña, alteraciones por eventos y migración de la hipoglucemia (PED-16, MEC-B)

- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Pestaña «Metabólico» entre Hematología y Accesos con la cronología «Alteraciones metabólicas» (fecha, alteración, valor opcional con unidad, observaciones) y «Diagnósticos · Metabólico». Hipoglucemia pregunta bolo EV, aumento del flujo y glucagón; hiperglucemia, insulina; cambiar la alteración las poda con auditoría. La hipoglucemia sale de `h-hemato`. Migración: «Sí» → un evento sin fecha con las preguntas sin responder y aviso; «No» queda como dato anterior (D14), sin eventos. Derivadas en resumen, epicrisis, desfasaje y exportación (hipoglucemia alguna vez, con tratamiento EV, hiperglucemia con insulina, recuento por alteración).
- **Evidence:** Navegador (localhost:5180). Pestaña «Metabólico» entre Hematología y Accesos, con «Alteraciones metabólicas» y «Diagnósticos · Metabólico» (4 sugerencias). Estado guardado escrito a mano: Alma Ríos «Hipoglucemia: Sí» → 1 evento sin fecha con aviso «Evento sin fecha (dato anterior a la cronología)… Ir al evento»; Mateo Cabrera «No» → 0 eventos y el aviso «Dato anterior a la cronología: «Hipoglucemia: No»…»; paciente sin respuesta → nada. Recargar dos veces no duplica (id fijo por paciente). Con clics reales en el evento migrado: la fecha no lleva asterisco; «Requirió bolo EV» = Sí, alteración → Hipernatremia: las tres preguntas desaparecen; al guardar sin fecha, auditoría «Edición en Alteraciones metabólicas · … · Descartado: Requirió bolo EV de dextrosa (Sí)». Epicrisis (motor): Guadalupe Herrera «Hipoglucemia, Hiperglucemia, Hiponatremia; hipoglucemia con tratamiento EV: Sí; hiperglucemia con insulina: Sí», Alma «Hipernatremia», Mateo «sin hipoglucemia (registro anterior)». Exportación: `hipoglucemia`, `hipoglucemia_tratamiento_ev`, `hiperglucemia_insulina`, `alteraciones_metabolicas`. Consola sin errores. `verificar-calculadoras.js` verde; nuevo `maqueta/tests/verificar-cronologias.js` 11/11. Contraste en rojo a propósito, solo por aserciones: 62/280 (`drafts` 30 y `hospitalization-tabs` 30 por la línea nueva y la hipoglucemia fuera de Hematología, `export-table` 2 por las columnas nuevas). Decisiones D14–D21 en docs/12. Demo: menos de 1.800 g, hipoglucemia del día 1; menos de 1.000 g, además hiperglucemia con insulina e hiponatremia; los demás sin eventos ni respuesta (antes la demo decía «No»).
- **Blocker:** none

### TASK-008 — Neuroimagen por estudios, hidrocefalia condicionada y migración (PED-14, MEC-B)

- **State:** DONE
- **Depends on:** TASK-007
- **Owner:** orchestrator
- **Acceptance:** Cronología «Neuroimagen» (fecha, tipo, hallazgo según el tipo, observaciones) en Neurológico, debajo de la clínica. Hidrocefalia y su tratamiento siguen como preguntas, visibles con al menos un estudio; borrar el último descarta la respuesta con auditoría (D20). Migración: «realizada: Sí» → un estudio sin fecha por tipo con su hallazgo; «No» queda como dato anterior (D14). Derivadas sobre todos los estudios (D18): recuento por tipo, peor ecografía, peor RMN, HIV, HIV III–IV, LPV; en resumen, epicrisis, desfasaje, Estadísticas y exportación. Caso: 4 ecografías (HIV II en la segunda) + 1 RMN → 5 estudios y «HIV grado II» como peor hallazgo.
- **Evidence:** Navegador (localhost:5180), demo nueva: 17 pacientes con estudios fechados; Facundo Aguirre → epicrisis «Neuroimagen: 4 ecografías cerebrales (peor hallazgo: HIV grado II); 1 RMN (peor hallazgo: Sin hallazgos).»; Alma Ríos HIV III + RMN LMPV focal → LPV «Sí». Estado guardado escrito a mano en Mateo Cabrera (`usDone` Sí con HIV grado II, `mriDone` No, hidrocefalia No): la pestaña muestra 1 estudio «D— · Ecografía cerebral · HIV grado II» con «Estudio sin fecha… Ir al estudio», la nota «resonancia magnética «no realizada»» y la hidrocefalia visible. Con clics reales: Ir al estudio → Eliminar → Confirmar → auditoría «Baja en Neuroimagen | estudio sin fecha · eliminado» y «Descarte de rama por cambio de cronología | Neuroimagen · Subcampos descartados: Hidrocefalia posthemorrágica (No)»; la sección de hidrocefalia desaparece. `verificar-cronologias.js` 22/22 (aceptación, «Pendiente» no es hallazgo, rango de RMN, HIV IV, LPV por RMN, TAC); `verificar-calculadoras.js` verde. Contraste en rojo a propósito, solo aserciones: 92/280 (`drafts` 30, `hospitalization-tabs` 30, `statistics` 19 y `stats-tabs` 9 por HIV desde los estudios, `schema` 2 porque el producto todavía poda la hidrocefalia con las preguntas viejas, `export-table` 2). Guía §3.4 punto 9.
- **Blocker:** none

### TASK-009 — Evaluación cardiovascular por eventos y migración (PED-11, MEC-B, D9)

- **State:** DONE
- **Depends on:** TASK-008
- **Owner:** orchestrator
- **Acceptance:** Cronología «Evaluación cardiovascular» (fecha, ecocardiograma, ductus con tratamiento —droga + n.º de ciclo— y cierre invasivo, función ventricular, HTP, DVA con cuáles, observaciones). Cardiopatía congénita una vez por paciente, arriba de la cronología (D16). Ciclos = pares droga + n.º distintos (D17); días con DVA fuera (D19). Migración: «Ecocardiograma: Sí» → un evento sin fecha con ductus, droga sin n.º y cierre; «No» queda como dato anterior. Derivadas en resumen, epicrisis, desfasaje, Estadísticas (DAP entre los que tuvieron ecocardiograma) y exportación. Caso: 2 ciclos y 3 ecocardiogramas → 3 eventos y «2 ciclos» en epicrisis y exportación.
- **Evidence:** Navegador (localhost:5180), demo nueva: 15 pacientes con eventos fechados; Facundo Aguirre → «Cardiopatía congénita: No. Ecocardiogramas: 3 | DAP: Sí (tratamiento: ibuprofeno; 2 ciclos; cierre invasivo: No) | … | DVA: No.»; Alma Ríos → «1 ciclo; cierre invasivo: Ligadura quirúrgica | Alteración de la función ventricular: Sí | HTP: Sí | DVA: Sí (Dopamina, milrinona)». Con clics reales en Facundo: evento nuevo con fecha obligatoria; ductus «Sí» abre tratamiento y cierre; Paracetamol abre «N.º de ciclo»; 3; ductus → «No» oculta los tres; al guardar, auditoría «Alta en Evaluación cardiovascular | evento del día 110 · Descartado: Tratamiento farmacológico del ductus (Paracetamol); N.º de ciclo (3)» y los ciclos siguen en 2. Estado guardado escrito a mano en Mateo Cabrera (eco Sí, cardiopatía Sí «CIV pequeña», DAP Sí, droga «Otro», ligadura): la cardiopatía queda arriba con su detalle; la cronología muestra 1 evento «D— · Sí · Sí · Otro (sin n.º de ciclo) · Ligadura quirúrgica» con aviso «Evento sin fecha…». Exportación: `ecocardiogramas`, `dap`, `dap_ciclos`, `dap_drogas`, `dap_cierre_invasivo`, `funcion_ventricular_alterada`, `htp`, `dva`; `cardio.chd` sigue en la vista de Base Maestra. `verificar-cronologias.js` 30/30; `verificar-calculadoras.js` verde. Contraste 92/280, solo aserciones (ningún TypeError ni ReferenceError): `drafts` 30, `hospitalization-tabs` 30, `statistics` 19, `stats-tabs` 9, `schema` 2, `export-table` 2. Guía §3.4 punto 9.
- **Blocker:** none

### TASK-010 — Revisión del corte 3: respuestas anteriores, ciclos sin dato y desfasaje

- **State:** DONE
- **Depends on:** TASK-009
- **Owner:** orchestrator
- **Acceptance:** Una respuesta anterior distinta de «Sí» («No», «Desconocido», «No aplica», «No consignado») se muestra como dato anterior en la pestaña, el resumen y la epicrisis, sin volverse «No» ni perderse. `dap_ciclos` queda vacío si algún ductus «Sí» no responde el tratamiento o una droga no tiene n.º (no 0). La estadística de DAP no cuenta como negativo un ductus sin responder. El desfasaje metabólico compara el contenido de los eventos, no la cantidad. Un borrador firmado antes del corte no queda desfasado por las claves nuevas. Auditoría de la migración: decisión D22 (en el producto).
- **Evidence:** Navegador (localhost:5180): estado escrito a mano en Mateo Cabrera con «Hipoglucemia: Desconocido», RMN realizada «Desconocido», eco «Sí» con ibuprofeno sin n.º → aviso «Dato anterior… «Hipoglucemia: Desconocido»»; Resumen «Hipoglucemia: sin responder», «Ductus: Sí» sin ciclos, «Neuroimagen: 1 estudio(s) · peor ecografía: HIV grado I». Responder hidrocefalia guarda el estado migrado; al recargar, «Mi guardia» lista un solo «Revisar» por elemento migrado (Mateo: 1 evento y 1 estudio; Sofía Benítez: 1 evento), sin duplicados. Motor: `discardClosedBranches` sobre copias de los 30 pacientes de la demo no descarta nada (las 2 fallas de `schema` en el contraste son del producto, que sigue podando con las preguntas viejas); un borrador de Facundo Aguirre con la foto sin `cardioEvents`/`neuroImaging`/`metabEvents` da 0 diferencias. `verificar-cronologias.js` 34/34; `verificar-calculadoras.js` verde; contraste 92/280 solo por aserciones (0 TypeError/ReferenceError). Nota: `verificar-*.js` no corre en `pnpm check` ni en CI (se corre a mano, como hasta ahora).
- **Blocker:** none

### TASK-011 — Corte 4: punto 3 narrativo, plantilla de alta, resumen sin alta y ingreso en Word (PED-17, PED-18, PED-19, PED-20)

- **State:** DONE
- **Depends on:** TASK-010
- **Owner:** orchestrator
- **Acceptance:** Punto 3 de la epicrisis = texto del ingreso firmado (secciones 1 a 5, sin «6. INDICACIONES»); sin ingreso firmado, párrafo de frases fijas sin datos inventados («sin responder»). Plantilla «Indicaciones al alta» en Configuración; «Usar plantilla» completa las indicaciones del egreso, pide confirmación si ya hay texto, queda editable y auditada; editar la plantilla no toca epicrisis (el texto se copia al generar). Internado: «Descargar resumen de internación» con fecha de corte (hoy por defecto, entre el ingreso y hoy), sin secciones de egreso, con la leyenda, en PDF o Word, auditado (quién, cuándo, corte, formato), sin cambiar estado ni epicrisis. «Descargar ingreso» en PDF o Word con el mismo texto; borrador con «borrador» en encabezado y archivo; auditado.
- **Evidence:** `node maqueta/tests/verificar-documentos.js` verde (punto 3 copia línea por línea el ingreso firmado y vuelve a frases fijas si el texto perdió los títulos; sin datos, siete «sin responder» y ningún «No»/normal; resumen sin egreso, con leyenda, no muta al paciente y respeta el corte; .docx con firma ZIP, seis partes, CRC por parte y el mismo texto línea por línea). Revisión: el renumerado tocaba cualquier línea «N. Mayúscula» (los diagnósticos «2. P22.0 …» pasaban a «3.2 P22.0 …»); ahora solo los cinco títulos exactos. El corte también recorta catéteres (instalados después fuera; retirados después, colocados al corte) y, con corte anterior a hoy, avisa que las respuestas sin fecha muestran lo último cargado. La epicrisis queda desfasada en «Punto 3» si se firma o enmienda el ingreso después de generarla. «Usar plantilla» no se ofrece con «Fallecido». Con el motor del commit anterior, 6 chequeos nuevos fallan; con el arreglado, verde. Mutación: con el filtro de corte desactivado, el chequeo del corte falla. Navegador (localhost:5180, Dra. Elena Torres): Agustina Medina → «Usar plantilla» completa y audita; con texto propio pide «Reemplazar»; «Descargar resumen de internación» muestra la leyenda al 22/11/2026, el corte 21/11 actualiza la vista y el 30/12 se rechaza; Word: `application/vnd…wordprocessingml.document`, 10 KB, firma `PK\x03\x04`, auditoría «Emisión de resumen de internación · Fecha de corte 21/11/2026 · Word (.docx)», estado y epicrisis sin cambios. Mateo Cabrera → «Descargar ingreso» firmado → `Ingreso_NEO_2026_000002.docx`; Agustina tras «Generar borrador» → encabezado «BORRADOR · SIN VALIDAR» y `Ingreso_NEO_2026_000013_borrador.docx`. Con «Fallecido» (estado armado a mano en Agustina y restaurado) la barra de plantilla no aparece. PDF: la descarga imprime solo el documento sin el recorte de la vista previa (`body.printing-doc` + `@media print`), **sin verificar con emulación de impresión**; la auditoría se escribe al pedir la impresión, aunque se cancele el diálogo. Consola sin errores. Otras `verificar-*.js` verdes. Contraste: 92/280 rojos, los mismos seis archivos que antes del corte (el producto del corte 3 vive en el PR #13).
- **Blocker:** none
- **Pendiente del médico:** texto de la plantilla de alta (M8); queda «ejemplo · A confirmar».
- **CI del PR #14 (10/12/2026):** fallaba el contraste (`tests/contrast`) porque esta rama no tenía el producto del corte 3 (PR #13, sin fusionar) ni el punto 3 nuevo. Se fusionó `claude/producto-pedidos-diciembre-2-corte-3` y se portó PED-17 al producto: `admissionNarrative` en `src/clinical-engine/drafts.ts` (punto 3 y foto de desfasaje), `ClinicalRecord.signedAdmission` cargado por el servidor desde el ingreso validado vigente con nombre de quien firmó, y el contraste lo toma de la maqueta. Local: vitest 440/440 (contraste de borradores 30/30), tsc, eslint, depcruise, prettier y build en verde; caso nuevo en `tests/integration/documents.test.ts` (solo corre en CI con Postgres).
- **Para el producto (resto):** PDF con Gotenberg y .docx en el servidor desde el mismo texto; auditoría de cada descarga; la plantilla «discharge» como tipo nuevo de plantilla; el resumen sin alta como generador puro en `src/clinical-engine/drafts.ts`.


### TASK-012 — Corte 5 provisorio: hoja de indicaciones imprimible (PED-21, D23)
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** «Hoja de indicaciones» en el ingreso arma la sección «6. INDICACIONES» del documento de ingreso, copiada tal cual (mismas líneas y orden, sugerencias con su rótulo, hasta el separador o el final del texto). Lleva «Formato provisorio · A confirmar», los datos del paciente y el origen: ingreso firmado con fecha y quién firmó, o borrador sin validar con «BORRADOR · SIN VALIDAR» y «_borrador» en el archivo. Sin documento o sin el título de la sección 6 no se arma y el botón queda deshabilitado con el motivo. Se descarga en PDF o Word, queda en la auditoría y no modifica al paciente. M1 sigue abierto: la hoja definitiva se hace con el Excel del servicio.
- **Evidence:** Local, 10/12/2026.
  - `node maqueta/tests/verificar-documentos.js` en verde, con 12 chequeos nuevos de la hoja: firmado, borrador, sin documento, sin título, sugerencias, sin separador y sin mutar al paciente.
  - Mutación: si se ignora el separador, falla «corta en el separador, sin el pie del ingreso».
  - Las otras `verificar-*.js` siguen en verde. El contraste con el producto (`tests/contrast`, 318/318) no cambia: los generadores existentes no se tocaron.
  - Navegador (localhost:5180, Dra. Elena Torres):
    - Agustina Medina, con borrador: la vista previa trae la sección 6 tal cual, con «BORRADOR · SIN VALIDAR» y «Tomado del borrador del ingreso, sin validar.».
    - Word → `Indicaciones_NEO_2026_000013_borrador.docx`, con auditoría «Descarga de la hoja de indicaciones · Del borrador del ingreso, sin validar · Word (.docx)».
    - Lucas Pereyra, sin borrador: botón deshabilitado con el motivo.
    - Consola sin errores.
  - El PDF usa la misma impresión que las otras descargas y no se verificó con emulación de impresión.
- **Blocker:** none
- **Para confirmar con el usuario:** si la hoja se puede emitir desde un borrador sin firmar (hoy sí, como el ingreso de PED-20) o solo desde el ingreso firmado.
