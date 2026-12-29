# 14 · Pedidos del médico: reunión y archivos (22/12/2026)

> **Estado:** notas y transcripción de la reunión leídas completas y contrastadas con la maqueta. Todo lo de §1 marcado «En la maqueta» está para validar con el médico; nada de esto pasó todavía al producto (`src/`).
>
> **Sin IA en esta etapa** (decisión de Alejo, 22/12/2026; coincide con ADR-001). Lo que en la reunión se habló de lectura automática queda en §1.5, sin maquetar.

Fuentes: notas y transcripción (documento privado, lo tiene Alejo), el Excel de la hoja de paro, el listado de sus fórmulas en PDF (revisión del 17/12/2026), el Excel del recetario general (lista provisoria) y el Word de plantillas de ingreso del 10/12/2026. Los Excel traen datos de pacientes: **no se guardan en el repositorio** y hay que pedirlos siempre en blanco.

## 1. Lista de cambios

### 1.1 Modificar

| PED | Qué cambia | Dónde | Estado |
| :--- | :--- | :--- | :--- |
| 33 | Botón «Hoja de paro» en la cabecera del paciente | Ingreso y Hospitalización | En la maqueta |
| 34 | Acceso al vademécum | Configuración → Catálogos cerrados | En la maqueta |
| 38 | Respiratorio: de 4 a 7 opciones (naricera, halo, CNAF, CPAP, CPAP ciclado, ventilación mecánica, alta frecuencia) | Ingreso → Indicaciones | En la maqueta; textos de 4 a confirmar |
| 39 | Ictericia pasa de complemento a **modelo**, junto a UCI, UTI y Básico | Ingreso → Indicaciones | En la maqueta; texto a confirmar |
| 41 | Ingreso, epicrisis, resumen e indicaciones con títulos, sangrías y membrete, en pantalla, PDF y Word | Vistas de impresión y descargas | En la maqueta; falta el logo |
| 42 | «Prematurez» pasa a **«Prematurez y screening»**, abierta para todos; quincenales con observaciones; ROP y quincenales, cada uno con su registro al lado | Hospitalización | En la maqueta |
| 42 | FEI y OEA se **mueven** del egreso a esa pestaña; en el egreso se muestran leídas | Hospitalización y Egreso | En la maqueta |
| 43 | «Cargar foto» abre la cámara del celular y deja la foto al lado del formulario | Recepciones | En la maqueta |
| 45 | Eliminar un registro pide el motivo | Cronologías | En la maqueta |

### 1.2 Crear

| PED | Qué se crea | Dónde | Estado |
| :--- | :--- | :--- | :--- |
| 33 | Hoja de paro calculada e imprimible | Cabecera del paciente | En la maqueta |
| 34 | Vademécum, vías y dieta actualizables | Configuración | En la maqueta |
| 35 | Hoja de paro **antes de nacer**, con nombre y peso fetal estimado | Inicio e Ingreso | En la maqueta |
| 36 | Controles de peso, talla y CC con **fecha libre**; se cargan también desde la hoja de paro | Nutrición y crecimiento | En la maqueta |
| 37 | Curvas de crecimiento y **resumen nutricional** descargable | Nutrición y crecimiento | En la maqueta; curvas aproximadas |
| 40 | Hoja de indicaciones en **Excel**, con cuadrícula de 24 h y copia para farmacia | Ingreso → Hoja de indicaciones | Propuesta provisoria |
| 42 | Registro de **ABR** (potenciales auditivos) | Prematurez y screening | En la maqueta; opciones a confirmar |
| 44 | Accesos rápidos a un **resumen de solo lectura**, pensado para el celular | Inicio | En la maqueta |
| 45 | **Historial** de cambios de cada paciente | Cabecera del paciente | En la maqueta |

### 1.3 Eliminar

Es poco, y conviene decirlo así: la reunión pidió sumar y mover más que sacar.

| Qué se saca | Por qué |
| :--- | :--- |
| El bloqueo de Prematurez en los que nacieron de término | El screening es de todos |
| «+ Ictericia» como complemento | Pasa a ser modelo |
| La opción respiratoria única «VNI» | Se divide en CPAP y CPAP ciclado |
| FEI y OEA como preguntas del egreso | Se cargan una sola vez, en la internación |
| El texto plano como formato final de los documentos | Lo reemplaza el formato con jerarquía |

La exportación **JSON no se elimina**: el médico la quiere usar. Ojo con subirla a una herramienta externa: identifica pacientes. Para eso está el CSV pseudonimizado.

### 1.4 Ya estaba: mostrárselo

Eco antes de las 14 semanas y desde las 14 (PED-22); indicaciones con guiones y bloques 6.1 a 6.5 (PED-24); elegir una sola opción respiratoria (PED-23); días en cada nivel de cuidados; controles de ROP con fecha; descarga del ingreso y del resumen sin alta en PDF y Word.

### 1.5 Fuera de esta etapa

| Tema | Motivo |
| :--- | :--- |
| Leer con IA el libro de partos o cualquier documento | **Sin IA en esta etapa.** La foto se transcribe a mano |
| Integración con la nueva ficha del hospital | Se retoma cuando esté funcionando |
| Tabla diaria de indicaciones | El médico definió que se genera **solo el día del ingreso** y después sigue en Excel |
| Servidor, usuarios y roles definitivos | Es del producto, no de la maqueta |

### 1.6 Qué tiene que mandar el médico

1. Esquema ideal del **recetario / hoja de indicaciones** (reemplaza la propuesta de PED-40).
2. Texto de la plantilla de **ictericia**.
3. Texto de **halo**, **alta frecuencia** y los parámetros propios de **CPAP** y **CPAP ciclado**.
4. **Logo** del hospital en imagen.
5. Indicadores que quiere en la base maestra.
6. Lista de usuarios con su rol.
7. Comentarios sobre Respiratorio y Recepciones después de probarlos.

## 2. PED-33 · Hoja de paro

- Botón **«Hoja de paro»** en la cabecera de los pacientes internados. Abre la hoja calculada y se imprime en una A4. La impresión queda en la auditoría con el peso usado.
- **Peso:** se toma de la ficha (dato único). Propone el último control de Nutrición y crecimiento, o el peso al nacer, y dice de dónde sale y de qué fecha. Si tiene más de 7 días, avisa. Sin peso no calcula. Fuera de 300 a 10.000 g tampoco: suele ser un peso cargado en kilos.
- **Fórmulas:** las del PDF, solo de la primera hoja del Excel. Tubo: ≤ 1.200 g → 2,5 mm; ≤ 2.200 g → 3,0 mm; más → 3,5 mm.
- **Decimales:** dos (tres por debajo de 0,1 mL). El Excel muestra uno. El cálculo no redondea.
- La hoja lleva la leyenda **«En validación: no usar en pacientes»** hasta la aprobación médica.

**Aceptación:** con 1.755 g, los 31 resultados coinciden con los que guarda el Excel (salvo el diámetro del tubo, que sigue el PDF).

## 3. PED-34 · Vademécum

- **Configuración → Catálogos cerrados → «Abrir y actualizar».** Medicamentos (653), vías (17) y dieta (39), con los textos tal como vinieron.
- Todos buscan y consultan. Solo Jefatura agrega, edita, desactiva o marca **«Neonatología»** para armar la lista corta.
- **Actualizar desde una lista:** se pegan las filas de Excel, se ve qué es nuevo, qué ya no figura y qué vuelve, y recién ahí se aplica. Nada se borra: se desactiva, y solo si se pide.
- Todavía no se conecta con las indicaciones: depende del alcance del recetario (guía de la reunión, §3.1).

**Aceptación:** pegar la misma lista no cambia nada; cada cambio queda en la auditoría.

## 3 bis. PED-35 a PED-45

| PED | Regla | Aceptación |
| :--- | :--- | :--- |
| 35 | Pide nombre y peso fetal estimado. No crea paciente ni guarda el peso como peso al nacer | La hoja dice «peso fetal estimado» y da los mismos resultados que con un peso medido |
| 36 | Cada control lleva fecha y al menos una medida. No reemplaza a los 5 controles fijos | Cargar el peso desde la hoja lo deja en Nutrición y crecimiento, y la hoja lo propone |
| 37 | Fenton con EG corregida, de 22 a 42 semanas. Sin sexo F o M no se dibuja la referencia. **Curvas aproximadas** hasta cargar las oficiales, dicho en el gráfico | Cada punto coincide con un control cargado; nada se interpola |
| 38 | VMI, CNAF y naricera con el texto del servicio. CPAP y CPAP ciclado repiten la línea del Word, que era una sola. Halo y alta frecuencia quedan con «_____» | Elegir una opción muestra solo su bloque |
| 39 | Modelo sin nivel asignado: no se propone solo. Se le puede sumar Respiratorio | Lo ya guardado se convierte y queda en la auditoría |
| 40 | Copia la sección 6 del ingreso, agrupada. El medicamento del vademécum se elige de una lista: la app no lo adivina | El Excel abre con dos hojas y una columna por hora |
| 41 | El texto no cambia: cambia cómo se ve | El Word y el PDF tienen las mismas líneas que el borrador |
| 42 | Fuera de los menores de 32 semanas o 1.500 g, quincenales y ROP se ofrecen sin contar como pendientes. FEI, OEA y ABR: resultado, fecha y observación | Un RN de término sin nada cargado sigue exportando «NA» en ROP y quincenales |
| 43 | La foto queda solo en la pantalla: no se guarda ni se sube. Se pueden cargar varios renglones de la misma foto | Al cerrar, no queda rastro de la imagen |
| 44 | Solo lectura, para todos los roles | A 390 px se lee sin desplazar de costado |
| 45 | Motivos: error de carga, error de tipeo, era de otro paciente, otro | Sin motivo no se elimina; el motivo queda en el historial |

## 4. Para confirmar con el médico

> **Respondidas el 28/12/2026.** Las respuestas y lo que cambió están en [docs/15](./15-respuestas-medico-diciembre.md). La tabla queda como registro de lo que se preguntó. Las preguntas nuevas siguen desde P17, en docs/15 §5.

| # | Pregunta | Qué hace hoy la maqueta |
| :--- | :--- | :--- |
| 1 ✅ | **Dobutamina:** la hoja calcula con ampollas de 50 mg/mL; el vademécum tiene 250 mg/20 mL (12,5 mg/mL). Con esa ampolla, el volumen de la hoja da **un cuarto** de la dosis. ¿Cuál usan? | Usa 50 mg/mL y avisa en la hoja |
| 2 ✅ | **Dobutamina:** a 1 mL/h pasan 20 µg/kg/min y el rango de la fila es 1-14. ¿Es a propósito? | Usa 20 y avisa |
| 3 ✅ | **Peso:** en la reunión pidió actualizarlo cada semana. ¿Antes de recuperar el peso al nacer, se usa el último o el de nacimiento? | Propone el último; se puede elegir |
| 4 ✅ | **Infusiones:** ¿24 mL es el volumen **final**, con la droga incluida? | Calcula para 24 mL finales y dice «a confirmar» |
| 4b ✅ | **Peso del día:** resuelto en la reunión. Se actualiza cada semana | Control con fecha libre (PED-36); avisa si tiene más de 7 días |
| 5 ✅ | **Surfactante:** los volúmenes valen para 80 mg/mL. El vademécum también tiene de 25 y 30 mg/mL. ¿Se agregan? | Solo 80 mg/mL, aclarado |
| 6 ✅ | **Adenosina:** ¿0,033 mL/kg (Excel) o 0,1 ÷ 3 exacto? Difieren 1 %. | 0,033 |
| 7 ✅ | **Decimales:** ¿con cuántos quiere ver los volúmenes? | Dos; tres si es menor de 0,1 |
| 8 ✅ | **Tubo:** el Excel llegaba a 4,0 mm por encima de 3.500 g y el PDF termina en 3,5. ¿Está bien? | 3,5 mm |
| 9 ✅ | **Segunda hoja del Excel** («Cálculo de drogas»: sedación, furosemida, insulina…). ¿También va? | No está |
| 10 ✅ | **Vademécum:** ¿quién lo mantiene y qué medicamentos son de Neonatología? Hay 5 filas repetidas y errores de tipeo. | Ninguno marcado; repetidos filtrables |
| 11 ✅ | **Cuadrícula de enfermería:** ¿a qué hora empieza el día? | De 8 a 7 |
| 12 ✅ | **Screening:** ¿las opciones de resultado de ABR son las que usan? | Normal, alterado, sin resultado, no realizado |
| 13 ✅ | **Ictericia:** a los que ya tenían un modelo UCI o UTI más Ictericia, ¿qué les corresponde? | Conservan UCI o UTI |
| 14 ✅ | **Modelo Ictericia:** al dejar de sumarse al Básico, la sección 6 queda con sus 3 líneas. ¿Cuál es el texto completo (alimentación, cuidados, controles)? | Las 3 líneas que ya había |
| 15 ✅ | **Halo:** con oxígeno registrado, ¿la app debe proponer Halo? | No: se elige a mano |
| 16 ✅ | **Rocuronio:** el listado dice 0,1 mg/kg, igual que el vecuronio. La [guía neonatal ANMF](https://www.seslhd.health.nsw.gov.au/sites/default/files/groups/Royal_Hospital_for_Women/Neonatal/Neomed/Rocuronium_ANMFv2.2_20260618.pdf) y el [Brigham and Women's](https://www.brighamandwomens.org:443/assets/BWH/pediatric-newborn-medicine/pdfs/premedication-endotracheal.pdf) usan 0,6 mg/kg para intubar. ¿Es correcto? | Usa 0,1 mg/kg, como el listado |

### 4.1 Qué cambiar con cada respuesta

La maqueta marca estos puntos con «Pendiente de decisión» y el **mismo número** de la tabla. Están en una sola lista, `DECISIONS` y `DECISION_ASSETS` en `maqueta/app.js`: al resolver una, se aplica el cambio, se saca de la lista (sus carteles desaparecen solos) y se marca ✅ arriba. No renumerar.

| # | Dónde se cambia |
| :--- | :--- |
| 1, 2 | `maqueta/arrest.js`, `INFUSIONS` › dobutamina: `presentation`, `ampoule`, `rate`, `range` y el aviso `warn` |
| 3 | `maqueta/arrest.js`, `weightOptions`: cuál se propone primero |
| 4 | `maqueta/arrest.js`, `INFUSION_VOLUME`, y el título de Infusiones en `arrestSheetHtml` |
| 5 | `maqueta/arrest.js`, `surfactant`: mL/kg por cada concentración |
| 6 | `maqueta/arrest.js`, `BOLUSES` › adenosina |
| 7 | `maqueta/arrest.js`, `fmtAmount` |
| 8 | `maqueta/arrest.js`, `tubeDiameter` |
| 9 | Hoja nueva: requiere su propio listado de fórmulas y sus casos de prueba |
| 10 | `maqueta/vademecum.js`: marca de Neonatología y repetidos; permiso de edición en la vista |
| 11 | `maqueta/xlsx.js`: primera hora de la cuadrícula |
| 12 | `maqueta/schema.js`, `ABR_OPTIONS` |
| 13 | `maqueta/app.js`, `upgradeServiceTemplates` |
| 14 | `maqueta/data.js`, `INDICATION_TEMPLATES` › Ictericia |
| 15 | `maqueta/data.js`, modalidades del bloque Halo |
| 16 | `maqueta/arrest.js`, `BOLUSES` › rocuronio: `dose` y `doseText`, y su caso en `verificar-pedidos-4.js` |

Recibido: **A** logo · **B** Excel de indicaciones en blanco · **C** textos respiratorios. Falta el de alta frecuencia (P22); el halo ya no se usa.

## 5. Después de validar

Mientras tanto, `tests/contrast` descuenta con nombre y apellido lo que la maqueta tiene y el producto no (`tests/contrast/pending-maqueta.ts`). Cuando el producto se ponga al día esas pruebas fallan a propósito: ahí se borra ese archivo.

El producto (`src/`) se pone al día en otra tarea: motor puro con los mismos casos de prueba, tabla del vademécum con migración, permisos en el servidor y auditoría.
