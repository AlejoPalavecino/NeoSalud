# 17 · Hoja de indicaciones editable y Tablero (30/12/2026)

> **Qué es:** las respuestas del médico a las preguntas 17 a 25 de [docs/15](./15-respuestas-medico-diciembre.md), los pedidos nuevos que mandó con ellas y qué se hizo con cada uno. Primero la maqueta y después el producto (§6).

Fuentes, en el orden en que llegaron: respuestas 17 a 25; tres audios y una captura de la hoja de indicaciones; Word «Diseño depurado»; Word «HE Indicadores», con las fórmulas; PDF «Selección Dashboard».

## 1. Respuestas

| # | Respuesta | Qué cambia |
| :---: | :--- | :--- |
| P17 ✅ | Survanta: 100 mg/kg, son 4 ml/kg | Nada: ya calculaba así. Se saca la advertencia |
| P18 ✅ | Vasopresina: 0,0002 a 0,0012 | Nada: ya mostraba ese rango. Se saca la advertencia |
| P19 ✅ | Dos decimales con menos de 1 ml | PED-63 |
| P20 ✅ | «N.º de caso» es el episodio de internación, no la historia clínica. Va en recetas y pedidos | PED-60 |
| P21 ✅ | Si se decide VNI, sale el renglón completo y el médico lo edita | PED-61 |
| P22 ✅ | Alta frecuencia es rara de entrada; por eso no la puso | PED-61 |
| P23 ✅ | Los 24 ml son el volumen final, con la droga incluida | Nada: ya calculaba así. Se saca la advertencia |
| P24 ✅ | En la epicrisis los códigos quedan, entre paréntesis y después del texto | PED-62 |
| P25 🟡 | Dos fotos, porque los datos están en dos hojas. Su idea es que el programa las lea | PED-64. La lectura queda abierta (P35) |

P26, P27 y P28 ([docs/16 §4](./16-epicrisis-concisa-e-indicaciones-al-alta.md)) no tuvieron respuesta y se vuelven a preguntar.

## 2. Lista de cambios

### 2.1 Modificar

| PED | Qué cambia | Dónde | Maqueta | Producto |
| :---: | :--- | :--- | :---: | :---: |
| 59 | La hoja de indicaciones se edita en el mismo recuadro, antes de descargarla | Ingreso → Hoja de indicaciones | ✅ | ✅ (sin Excel, §6) |
| 61 | CPAP y NIPPV son un solo bloque, «VNI», con el renglón completo. Alta frecuencia no se ofrece | Ingreso → Indicaciones | ✅ | Pendiente (depende de PED-38) |
| 62 | El código CIE-10 va después del diagnóstico, entre paréntesis | Epicrisis | ✅ | ✅ |
| 63 | Dos decimales por debajo de 1 ml | Hoja de paro | ✅ | Pendiente (la hoja de paro no está en el producto) |
| 64 | Hasta dos fotos, tres orígenes, con la recomendación de cómo sacarlas | Recepciones | ✅ | ✅ |
| 65 | Filtro por período: el libro ya no muestra solo el último mes | Recepciones | ✅ | ✅ |
| 68 | Edad gestacional en los seis grupos del documento, y peso con los mismos cortes que el Tablero | Estadísticas → Población | ✅ | ✅ |

### 2.2 Crear

| PED | Qué se crea | Dónde | Maqueta | Producto |
| :---: | :--- | :--- | :---: | :---: |
| 60 | N.º de caso, propio de cada internación | Identificación y nacimiento; hoja de indicaciones | ✅ | ✅ |
| 66 | **Tablero:** 12 tarjetas y 6 paneles, con filtros y comparación | Menú → Tablero | ✅ | ✅ |
| 66 | Estado a los 28 días de los nacidos en el hospital | Recepciones | ✅ | ✅ |
| 66 | Camas operativas con fecha de vigencia | Configuración | ✅ | ✅ |
| 67 | Reingreso (y si fue programado y por lo mismo), motivo del traslado y fin de las drogas vasoactivas | Ingreso, egreso y cardio | ✅ | ✅ |

### 2.3 Eliminar

| Qué se saca | Por qué |
| :--- | :--- |
| Alta frecuencia como bloque de indicaciones del ingreso | P22. La modalidad sigue en la cronología respiratoria |
| Advertencias de Survanta, vasopresina, volumen de infusión y decimales | Confirmados: P17, P18, P19 y P23 |
| Todo lo de facturación y dinero del «Diseño depurado» | Pedido expreso: «ignorar facturación y plata» |

## 3. Reglas

### PED-59 · Hoja de indicaciones editable

Lo que marcó: en Medicaciones salía el texto del ingreso («20 mg/kg de carga») y no la dosis final; vía y «cada 24 h» quedaban vacíos; «antibióticos de primera línea» no le sirve a enfermería; y del PHP enfermería necesita el volumen real («200 ml de dextrosa al 10 % a 5 ml/hora»).

- **El ingreso dice la conducta; la hoja, qué hacer.** La hoja arranca con la sección 6 del ingreso y se guarda aparte. Editarla no cambia el ingreso.
- **La app propone, el médico decide.** Donde hay una dosis por kilo aparece «Usar 24 mg»; nada se calcula solo.
- **No adivina.** Un rango («5-10 mg/kg»), dos vías o dos intervalos posibles, o «2.500» (¿dos mil quinientos o dos y medio?) quedan sin propuesta. Vía e intervalo se completan solo si están escritos.
- **Carga y mantenimiento** son dos renglones.
- **PHP:** con el aporte, la concentración y el peso da ml/h y flujo de glucosa. Avisa si el volumen preparado no alcanza para 24 h.
- **Horarios:** al marcar la primera toma con «cada 8 h» se marcan las otras.
- **Peso:** el de trabajo. Si cambia, avisa qué dosis se calcularon con el anterior.
- **Lo que falta** se lista antes de descargar y no lo impide: la hoja también se completa a mano.
- Editan los que firman, con el bebé internado. Cada cambio queda en la auditoría.

### PED-66 · Tablero

Sale de «HE Indicadores» (fórmulas) y «Selección Dashboard» (qué se muestra). Los códigos (R04, O05…) son los de ese documento.

- **Tarjetas:** nacidos vivos, pacientes ingresados, días-paciente, ocupación, estancia media, giro-cama, días de cuidados intensivos, días de ARM, días de vía central, mortalidad bruta, mortalidad neonatal institucional y reingreso a 72 h.
- **Paneles:** nacimientos y recepción; flujo; cuidados y soporte; demanda y perfil; capacidad; resultados y mortalidad. Se suma **morbilidad** (IAAS, infección de catéter, NAVM, DBP, ROP), que pidió mantener: son los mismos cálculos de Estadísticas.
- **Sin semáforos** ni metas, como pide el PDF.
- **Denominador cero:** «No calculable», nunca 0 %. Lo que falta se muestra al lado y no se cuenta como «No».
- **Días-paciente:** presentes al cierre del día, más los que entraron y salieron ese día. No cuentan el día del egreso.
- **Un embarazo doble** es un evento obstétrico y dos nacidos vivos.
- **Microprematuro** (corrección del médico): menos de 26 semanas, o menos de 750 g. Ver P29.
- **Mortalidad neonatal institucional:** nacidos en el hospital que fallecieron antes de los 28 días, estén donde estén. Hasta tener el dato de todos figura como «provisional».
- **Comparación** con el período anterior solo si ese período está cargado entero.

### PED-64 · Fotos de Recepciones

Orígenes: libro de partos (apaisado, dos páginas; avisa que los renglones pueden estar corridos), carnet perinatal online y cartilla de sala de partos (dos hojas). Las fotos quedan solo en la ventana: no se guardan ni se envían. La aplicación no las lee (ADR-001, P35).

## 4. Aceptación

| PED | Cómo se comprueba |
| :---: | :--- |
| 59 | Cafeína 20 mg/kg con 1.200 g → 24 mg. 2 kg, 60 ml/kg/día y dextrosa al 10 % → 5 ml/h, el ejemplo del audio |
| 59 | Editar la hoja no cambia el ingreso, y el PDF sale con lo editado |
| 62 | «Ictericia neonatal, no especificada (CIE-10 P59.9)» |
| 66 | Un caso chico con las cuentas hechas a mano: 3 internaciones, 4 nacimientos con un embarazo doble y un cambio de camas a mitad de mes |
| 66 | Los niveles y los soportes suman los días-paciente; ningún porcentaje fuera de 0 a 100 |
| 66 | El producto da los mismos números que la maqueta, también desde la base de datos |

Pruebas: `node maqueta/tests/verificar-pedidos-8.js` y `tests/contrast/indicators.test.ts`.

## 5. Preguntas para el servicio

El número es el mismo que se ve en los carteles de la maqueta.

| # | Pregunta | Mientras tanto |
| :---: | :--- | :--- |
| P26 🟡 | Epicrisis: lo contestado «No» tampoco sale, y los resultados normales sí. ¿Está bien? | Así |
| P27 🟡 | El resumen de internación, ¿también va solo con lo positivo? | Marca lo que falta |
| P28 🟡 | Falta el texto que usa el servicio para las indicaciones al alta | Uno de ejemplo |
| P29 🟡 | Microprematuro: ¿un bebé de 750 g justos entra? | No entra |
| P30 🔴 | ¿Una hoja de indicaciones por día, que arranque copiando la del día anterior? | Una sola, la del ingreso |
| P31 🟡 | Cafeína: ¿por qué vía y cada cuántas horas sale? El texto del ingreso no lo dice | La hoja lo marca para completar |
| P32 🟡 | N.º de caso: ¿quién lo asigna y cuándo? | Se escribe a mano |
| P33 🔴 | ¿Cuántas camas operativas hubo en cada mes de 2026? | 12, de ejemplo |
| P34 🔴 | ¿Quién averigua cómo está a los 28 días el bebé que se fue de alta? | La mortalidad neonatal queda provisional |
| P35 🔴 | Leer las fotos solo exige mandarlas a un servicio externo. ¿El hospital lo autoriza? | Se transcribe con la foto al lado |

También falta una cartilla y una página del libro de partos **en blanco**, y el carnet perinatal cuando esté disponible.

## 6. Producto

- **Hecho:** PED-59, 60, 62, 64, 65, 66, 67 y 68. Tablero: [`producto-tablero-y-recepciones.md`](../odd/tasks/producto-tablero-y-recepciones.md).
- **Falta de PED-59:** la descarga en Excel y las sugerencias de medicación al escribir. Dependen del vademécum (PED-34) y del logo del hospital (PED-49), que están solo en la maqueta.
- **Pendiente:** PED-61 y 63 dependen de partes que el producto todavía no tiene (bloques respiratorios por soporte y hoja de paro). Van con PED-33 a 58 ([docs/15 §6](./15-respuestas-medico-diciembre.md), [docs/16 §5](./16-epicrisis-concisa-e-indicaciones-al-alta.md)).

Tablero de la maqueta: [`maqueta-hoja-editable-y-tablero.md`](../odd/tasks/maqueta-hoja-editable-y-tablero.md).
