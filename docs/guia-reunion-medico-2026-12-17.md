# Guía para la reunión con el jefe de Neonatología

> Preparada el 17/12/2026 con los pendientes de [11](./11-pedidos-medico-diciembre.md), [12](./12-pedidos-medico-diciembre-2.md) y [13](./13-pedidos-medico-diciembre-3.md), el último audio y el Excel del recetario.
> Cada punto dice **en qué sección**, **para qué funcionalidad**, **qué nos falta** y **qué hace hoy el sistema mientras tanto**. Hay lugar para anotar la respuesta.
>
> **Prioridad:** 🔴 bloquea algo que queremos hacer ya · 🟡 hay una solución provisoria andando · ⚪ mejora, se puede dejar para después.

## Orden sugerido

1. **Mostrarle lo nuevo** (10 min, §0). Que lo valide en pantalla.
2. **Indicaciones y recetario** (§3). Es la decisión más grande.
3. **Neurología** (§4). Es lo próximo a implementar.
4. **El resto** (§1, §2, §5, §6, §7), según el tiempo.
5. **Cierre:** qué material manda y para cuándo (§8).

---

## 0. Para mostrarle y que valide

Ya está hecho en la maqueta y en la aplicación. Conviene que lo vea y diga «sí» o «cambiar»:

- [ ] **Método de EG:** FUM confiable, eco precoz (< 14 sem), eco tardía (≥ 14 sem) y Capurro / Ballard. Los «eco < 20 sem» viejos quedan como «opción anterior».
- [ ] **Fecha de corte del resumen:** ahora deja elegir cualquier día desde el ingreso.
- [ ] **EG corregida** en la cabecera (ej. «EG corregida 33+4»).
- [ ] **Cabecera de Hospitalización:** cambio de nivel y aislamiento desde ahí.
- [ ] **Nutrición:** vitaminas A-C-D, fosfato y calcio (día de inicio). La epicrisis suma la línea «Suplementos: …».
- [ ] **Indicaciones del ingreso:** bloques 6.1, 6.2… y líneas con guion. «+ Respiratorio» se suma aunque no haya soporte cargado, con el selector «Soporte a indicar» (VMI, VNI, CNAF, naricera o «_____»).

Observaciones: ____________________________________________

---

## 1. Configuración del servicio

| # | Funcionalidad | Qué nos falta | Mientras tanto | Prioridad |
| :--- | :--- | :--- | :--- | :--- |
| 1.1 | **Financiador** en el ingreso | La lista real de obras sociales y prepagas con las que trabaja el servicio. | Lista de ejemplo, editable en Configuración. | 🟡 |
| 1.2 | **Calculadora Kaiser** (sepsis precoz) | La **incidencia local de sepsis precoz** (por 1.000 nacidos vivos) del hospital. Sin ese número la calculadora no calcula. | En el producto queda «sin configurar»; la maqueta usa 0,5 de ejemplo. | 🔴 |
| 1.3 | **Selector de nivel de cuidados** | El **protocolo de categorización** UCI / UTI / básico (archivo o enlace), para el botón «Ver protocolo». | Sin protocolo cargado, el enlace no aparece. | ⚪ |

**Preguntas**
- 1.1 ¿Nos pasás la lista de financiadores, o alguien de admisión que la tenga? → ____________
- 1.2 ¿Cuál es la incidencia local de sepsis precoz? ¿De qué año o fuente sale? → ____________
- 1.3 ¿Querés que el protocolo quede enlazado desde el selector de nivel? ¿Nos lo mandás? → ____________

---

## 2. Recepciones (libro de nacimientos)

| # | Funcionalidad | Qué nos falta | Mientras tanto | Prioridad |
| :--- | :--- | :--- | :--- | :--- |
| 2.1 | **Formulario de recepción** | La **planilla de recepción en blanco** que hoy fotografía, para cotejar campo por campo. | Usamos las variables de «Recepción y reanimación» de la ficha. | 🟡 |
| 2.2 | **«Cargar foto de la planilla»** | Definir cómo se carga la foto: **transcripción asistida** (foto al lado del formulario, la escribe una persona) o **lectura automática** (OCR). | En la maqueta está simulada. | 🟡 |

**Preguntas**
- 2.1 ¿Nos mandás la planilla de recepción **en blanco**? → ____________
- 2.2 ¿Te sirve ver la foto al lado y transcribir? La lectura automática se equivoca con letra manuscrita y cada dato habría que confirmarlo igual. → ____________

---

## 3. Ingreso → Indicaciones y hoja de recetario 🔴

Es el punto central. Del Excel que mandó sale que la hoja del hospital es un **recetario diario**:
- **Encabezado:** paciente, Nº de caso, obra social, Nº de afiliado, pabellón, cama, edad, sexo, superficie corporal, peso y fecha.
- **Medicación:** 21 renglones con droga (elegida del vademécum), dosis, vía, intervalo, horarios del 1 al 24 y observación.
- **Resto de la hoja:** dieta, indicaciones de enfermería, esquema de insulina, diagnóstico, y firma del médico y de farmacia.

En el audio dijo que la quiere rehacer, agrupada en: **aportes y nutrición**, **cuidados UCI/UTI**, **medicación**, **respiratorio** y **exámenes**.

> ⚠️ **Antes de arrancar:** el Excel tenía cargados los datos de un paciente real. **Pedirle que los modelos los mande siempre en blanco.** No los guardamos en ningún lado.

### 3.1 Alcance: la decisión más grande

| Opción | Qué significa | Tamaño |
| :--- | :--- | :--- |
| **A. Solo el ingreso** | Las indicaciones del ingreso (sección 6) se imprimen con el formato del recetario. Las de los días siguientes siguen en papel o en el Excel. | Chico |
| **B. Indicaciones diarias** | Cada día se hace una hoja nueva que copia la anterior. El médico la modifica y la firma, y farmacia la ve. Reemplaza el Excel. | Grande: un módulo nuevo, de varias semanas |

**Preguntas**
- ¿Querés que el sistema reemplace el recetario **de todos los días** (B) o solo el del ingreso (A)? → ____________
- Si es B: ¿quién arma la hoja de cada día (planta, guardia, residente)? ¿A qué hora se cierra? → ____________
- ¿La hoja nueva se arma **copiando la del día anterior**? → ____________

### 3.2 Medicación y vademécum

| # | Qué nos falta | Por qué importa |
| :--- | :--- | :--- |
| 3.2.1 | Saber si el **vademécum está actualizado** (él mismo dudó). | Trae 653 presentaciones de todo el hospital. |
| 3.2.2 | Un **vademécum de Neonatología**, o permiso para filtrar el del hospital. | La mayoría es de adultos (alprazolam, atorvastatina, óvulos…). |
| 3.2.3 | **Quién lo mantiene** (farmacia o el servicio) y cada cuánto se actualiza. | Se puede editar e importar en Configuración, como los financiadores. |
| 3.2.4 | Las drogas neonatales que faltan. | No están, por ejemplo, poractant o beractant con su nombre, ni paracetamol IV. También tiene errores de tipeo (LEVETIRACETAN, LORAZEPAN…). |

**Preguntas**
- ¿Hablás con farmacia por un vademécum actualizado, idealmente ya filtrado para Neonatología? → ____________
- ¿Querés que **solo se pueda elegir** del vademécum, o también escribir una droga que no esté? → ____________

### 3.3 Dosis

| Opción | Qué significa |
| :--- | :--- |
| **Dosis libre** | El médico escribe «5 mg». El sistema no calcula nada. |
| **Dosis por kilo** | El médico escribe «5 mg/kg» y el sistema calcula la dosis con el peso del día. Necesita una **fuente de rangos de dosis** (cuál usan: Neofax, el formulario del hospital, etc.) para avisar si una dosis está fuera de rango. |

**Preguntas**
- ¿Dosis libre o dosis por kilo con el cálculo? → ____________
- Si es por kilo, ¿qué fuente de dosis usan como referencia? → ____________
- ¿Se calcula con el **peso del día** o con el **peso de nacimiento** hasta recuperarlo? → ____________
- ¿Las **infusiones** (dopamina, fentanilo…) llevan dilución y velocidad (ml/h)? → ____________

### 3.4 Vías, horarios y dieta

**Preguntas**
- **Vías:** la tabla del Excel no tiene las **intratraqueal** (surfactante) ni los **catéteres umbilicales**. ¿Las agregamos? ¿Alguna otra? → ____________
- **Horarios 1 a 24:** ¿se marcan las horas de cada dosis, o alcanza con el intervalo («cada 8 h») y que el sistema proponga los horarios? → ____________
- **Dieta:** la lista del Excel tiene 39 productos, la mayoría de adultos. Faltan, por ejemplo, la **leche materna** o de banco y las fórmulas de término. ¿Nos pasás la lista de Neonatología? → ____________
- **Esquema de insulina:** ¿lo usan en Neonatología o es de la hoja general del hospital? → ____________

### 3.5 Encabezado y firmas

| Dato del recetario | ¿Lo tenemos? |
| :--- | :--- |
| Nombre, Nº de caso (HC), obra social, sexo, peso, fecha, diagnóstico | Sí, se toma de la ficha |
| Edad | Sí, como días de vida |
| **Nº de afiliado** | **No** |
| **Pabellón y cama** | **No.** Las cunas son intercambiables, pero el recetario pide cama. |
| **Superficie corporal** | **No.** Se puede calcular con una fórmula publicada solo si hay **peso y talla** cargados. |

**Preguntas**
- ¿Agregamos Nº de afiliado y cama a la ficha? ¿La cama la carga enfermería al ubicar al paciente? → ____________
- ¿Usan la superficie corporal en Neonatología? Si sí, ¿con qué fórmula? → ____________
- **Farmacia:** ¿firma dentro del sistema (sería un usuario nuevo) o sobre el papel impreso? → ____________

### 3.6 Textos de las indicaciones del ingreso

| # | Qué nos falta | Mientras tanto | Prioridad |
| :--- | :--- | :--- | :--- |
| 3.6.1 | El **archivo con la corrección de «+ Respiratorio»** que mencionó (M9). No llegó. | Los bloques VMI, VNI, CNAF y naricera tienen el texto anterior. | 🟡 |
| 3.6.2 | El texto del complemento **Ictericia** (M8). | Texto de ejemplo marcado «A confirmar». | 🟡 |
| 3.6.3 | La revisión de los textos de los **modelos UCI, UTI y Básico** en pantalla. | Son los que mandó; falta que los vea ya armados. | ⚪ |
| 3.6.4 | El **orden de los bloques**. Hoy: 6.1 aportes y nutrición · 6.2 cuidados · 6.3 medicación · 6.4 exámenes · 6.5 respiratorio. En el audio nombró **respiratorio antes que exámenes**. | Respiratorio va después de exámenes, como pedía el mensaje escrito. | 🟡 |

**Preguntas**
- ¿Nos reenviás el archivo de «+ Respiratorio»? → ____________
- ¿Respiratorio va **antes o después** de exámenes? → ____________

---

## 4. Hospitalización → Neurológico 🔴

Lo próximo a implementar (corte 3). **Sin estas respuestas no arrancamos.**

| # | Funcionalidad | Propuesta para confirmar | Respuesta |
| :--- | :--- | :--- | :--- |
| 4.1 | **Hipotermia terapéutica** (D27) | Si es «Sí»: **duración** (completa 72 h / interrumpida antes de las 72 h + motivo) y **recalentamiento** (sin complicaciones / con convulsiones / con otras + detalle). Frase en el resumen: «Recibe hipotermia terapéutica durante 72 h según protocolo, con recalentamiento sin complicaciones». ¿Falta algo (hora de inicio, temperatura objetivo)? | ________ |
| 4.2 | **Hipotermia «solo en asfixia»** | La pregunta se ve para todos los pacientes y la frase sale solo si la respuesta es «Sí». Así el sistema no decide quién tuvo asfixia. ¿Está bien? | ________ |
| 4.3 | **EEG, EEGa y VideoEEG** (D28) | Se suman a la cronología de neuroimágenes. Resultado: normal / alterado sin crisis eléctricas / con crisis eléctricas / pendiente + observaciones. ¿Son esas las opciones? | ________ |
| 4.4 | **Anticonvulsivantes** | Hasta 3, de esta lista: fenobarbital, levetiracetam, difenilhidantoína, lidocaína, benzodiacepina, otro. ¿Falta alguno? ¿Va la dosis? | ________ |
| 4.5 | **«Qué fármaco queda»** (D29) | Campo «Anticonvulsivante al corte/egreso»: uno o más de los usados, «otro» o «ninguno». | ________ |
| 4.6 | **Nombre del diagnóstico** | «Hidrocefalia posthemorrágica» pasa a **«Dilatación ventricular posthemorrágica»**. Si es «Sí»: punciones evacuadoras (cuántas) y tratamiento. | ________ |
| 4.7 | **Derivaciones** (D30) | El mensaje repitió «ventrículo-externa». ¿La tercera es **ventrículo-peritoneal**? Lista: reservorio / ventrículo-externa / ventrículo-subgaleal / ventrículo-peritoneal, pudiendo marcar varias. | ________ |
| 4.8 | **Párrafo neurológico** de la epicrisis y el resumen | Este orden: hipotermia → electrofisiología → convulsiones y fármacos → neuroimágenes → hemorragia → dilatación, punciones y derivación. Solo lo registrado. | ________ |

---

## 5. Hospitalización → Cardiovascular

| # | Funcionalidad | Qué nos falta | Mientras tanto | Prioridad |
| :--- | :--- | :--- | :--- | :--- |
| 5.1 | **Días con drogas vasoactivas** (D19) | Saber si quiere registrar **inicio y fin** de cada droga, para contar los días. | Se informa «requirió DVA» y cuáles, sin días. | ⚪ |

**Pregunta:** ¿te importa el número de días con DVA en la epicrisis o en las estadísticas? → ____________

---

## 6. Egreso

| # | Funcionalidad | Qué nos falta | Mientras tanto | Prioridad |
| :--- | :--- | :--- | :--- | :--- |
| 6.1 | **Plantilla de indicaciones al alta** (M8) | El **texto del servicio** (controles, vacunas, pesquisas, pautas de alarma…). | Texto de ejemplo «A confirmar» que precarga el egreso. | 🟡 |

**Pregunta:** ¿nos mandás el texto que hoy le dan a las familias al alta? → ____________

---

## 7. Preguntas generales

- ¿Hay alguna otra planilla en papel o Excel que usen y que el sistema debería reemplazar (balance, enfermería, pase de guardia)? → ____________
- ¿Quién más del servicio debería probar la maqueta antes de usarla de verdad? → ____________

---

## 8. Cierre: qué manda y para cuándo

| Material | ¿Quién? | ¿Para cuándo? |
| :--- | :--- | :--- |
| Respuestas de neurología (§4) | | |
| Decisión del recetario: ingreso o diario (§3.1) | | |
| Vademécum actualizado / de Neonatología (§3.2) | | |
| Fuente de dosis, si va dosis por kilo (§3.3) | | |
| Excel del recetario **propuesto**, en blanco (M1) | | |
| Archivo de «+ Respiratorio» (M9) | | |
| Textos de Ictericia y del alta (M8) | | |
| Planilla de recepción en blanco (§2.1) | | |
| Incidencia local de sepsis precoz (§1.2) | | |
| Lista de financiadores (§1.1) | | |
