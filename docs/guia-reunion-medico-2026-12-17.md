# Guía para la reunión con el jefe de Neonatología

> Preparada el 17/12/2026 con los pendientes de [11](./11-pedidos-medico-diciembre.md), [12](./12-pedidos-medico-diciembre-2.md) y [13](./13-pedidos-medico-diciembre-3.md), el último audio y el Excel del recetario.
>
> Cada punto dice **📍 dónde está en la aplicación** (sección del menú → pantalla o pestaña → bloque), **para qué funcionalidad**, **qué nos falta** y **qué hace hoy el sistema mientras tanto**. Hay lugar para anotar la respuesta.
>
> **Prioridad:** 🔴 bloquea algo que queremos hacer ya · 🟡 hay una solución provisoria andando · ⚪ mejora, se puede dejar para después.
>
> **🆕** marca algo que todavía no existe en la aplicación: la ubicación es la que proponemos.

## Mapa: qué queda pendiente en cada sección

El menú de la aplicación tiene **Clínica** (Inicio, Recepciones, Ingreso, Hospitalización y epicrisis), **Gestión** (Importar datos, Estadísticas, Exportar) y **Sistema** (Configuración, Administración).

| Sección del menú | Pantalla / pestaña | Pendiente | Punto | Prioridad |
| :--- | :--- | :--- | :--- | :--- |
| **Inicio** | — | Nada pendiente | — | — |
| **Recepciones** | Libro de recepción | Planilla de recepción en blanco | 2.1 | 🟡 |
| | «Cargar foto de la planilla» | Transcripción asistida o lectura automática | 2.2 | 🟡 |
| **Ingreso** | Identificación y nacimiento | 🆕 Nº de afiliado | 3.5 | 🟡 |
| | Borrador del ingreso → Indicaciones (sección 6) | Archivo de «+ Respiratorio», texto de Ictericia, orden de los bloques | 3.6 | 🟡 |
| | Borrador del ingreso → «Hoja de indicaciones (Word)» | Formato definitivo del recetario | 3.1 | 🔴 |
| | Borrador del ingreso → Indicaciones → 🆕 medicación | Vademécum, dosis, vías, horarios | 3.2 a 3.4 | 🔴 |
| **Hospitalización y epicrisis** | 🆕 Pestaña «Indicaciones del día» | Si el sistema reemplaza el recetario diario | 3.1 | 🔴 |
| | Cabecera del paciente | 🆕 Cama | 3.5 | 🟡 |
| | Pestaña **Neurológico** | Hipotermia, EEG, anticonvulsivantes, dilatación ventricular, derivaciones | 4.1 a 4.7 | 🔴 |
| | Pestaña **Cardiovascular** | Días con drogas vasoactivas | 5.1 | ⚪ |
| | Pestaña **Epicrisis y egreso** | Párrafo neurológico | 4.8 | 🔴 |
| | Pestaña **Epicrisis y egreso** → Indicaciones al alta | Texto del servicio | 6.1 | 🟡 |
| **Importar datos · Estadísticas · Exportar** | — | Nada pendiente | — | — |
| **Configuración** | Datos institucionales | Incidencia local de sepsis precoz (Kaiser) | 1.2 | 🔴 |
| | Niveles de cuidado y cunas | Enlace al protocolo de categorización | 1.3 | ⚪ |
| | Catálogos cerrados | Lista de financiadores; 🆕 vademécum, vías y dieta | 1.1 · 3.2 · 3.4 | 🟡 |
| | Plantillas de indicaciones | Textos de «+ Respiratorio», Ictericia y alta | 3.6 · 6.1 | 🟡 |
| **Administración** | Usuarios y roles | 🆕 Rol «Farmacia», si firma dentro del sistema | 3.5 | 🟡 |

## Orden sugerido

1. **Mostrarle lo nuevo** (10 min, §0). Que lo valide en pantalla.
2. **Indicaciones y recetario** (§3). Es la decisión más grande.
3. **Neurología** (§4). Es lo próximo a implementar.
4. **El resto** (§1, §2, §5, §6, §7), según el tiempo.
5. **Cierre:** qué material manda y para cuándo (§8).

---

## 0. Para mostrarle y que valide

Ya está hecho en la maqueta y en la aplicación. Conviene que lo vea y diga «sí» o «cambiar»:

| ✔ | Qué | 📍 Dónde |
| :--- | :--- | :--- |
| [ ] | **Método de EG:** FUM confiable, eco precoz (< 14 sem), eco tardía (≥ 14 sem) y Capurro / Ballard. Los «eco < 20 sem» viejos quedan como «opción anterior». | **Ingreso** → Edad gestacional y antropometría |
| [ ] | **EG corregida** en la cabecera (ej. «EG corregida 33+4»). | Cabecera del paciente (**Ingreso** y **Hospitalización y epicrisis**) |
| [ ] | **Cambio de nivel y aislamiento** desde la cabecera. | **Hospitalización y epicrisis** → cabecera |
| [ ] | **Nutrición:** vitaminas A-C-D, fosfato y calcio (día de inicio). | **Hospitalización y epicrisis** → Nutrición y crecimiento → Inicio de suplementos |
| [ ] | La línea «Suplementos: …» en la epicrisis. | **Hospitalización y epicrisis** → Epicrisis y egreso |
| [ ] | **Fecha de corte del resumen:** ahora deja elegir cualquier día desde el ingreso. | **Hospitalización y epicrisis** → Epicrisis y egreso → Resumen de internación |
| [ ] | **Indicaciones con bloques 6.1, 6.2… y guiones.** «+ Respiratorio» se suma sin soporte cargado, con el selector «Soporte a indicar» (VMI, VNI, CNAF, naricera o «_____»). | **Ingreso** → Borrador del ingreso → Indicaciones |

Observaciones: ____________________________________________

---

## 1. Configuración del servicio

📍 **Configuración** (menú Sistema)

| # | Funcionalidad | 📍 Dónde se carga → dónde se usa | Qué nos falta | Mientras tanto | Prioridad |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1.1 | **Financiador** del paciente | Configuración → Catálogos cerrados → Financiadores → se elige en **Ingreso** → Identificación y nacimiento → «Financiador» | La lista real de obras sociales y prepagas con las que trabaja el servicio. | Lista de ejemplo, editable. | 🟡 |
| 1.2 | **Calculadora Kaiser** (sepsis precoz) | Configuración → Datos institucionales → «Incidencia local de sepsis precoz» → se usa en **Ingreso** → Parto y rotura de membranas | La **incidencia local de sepsis precoz** (por 1.000 nacidos vivos) del hospital. Sin ese número la calculadora no calcula. | En el producto queda «sin configurar»; la maqueta usa 0,5 de ejemplo. | 🔴 |
| 1.3 | **Protocolo de categorización** | Configuración → Niveles de cuidado y cunas → «Enlace al protocolo» → aparece como «Ver protocolo» junto al selector de nivel | El protocolo UCI / UTI / básico (archivo o enlace). El campo ya existe; solo falta el enlace. | Sin enlace, el botón no aparece. | ⚪ |

**Preguntas**
- 1.1 ¿Nos pasás la lista de financiadores, o alguien de admisión que la tenga? → ____________
- 1.2 ¿Cuál es la incidencia local de sepsis precoz? ¿De qué año o fuente sale? → ____________
- 1.3 ¿Querés el protocolo enlazado desde el selector de nivel? ¿Dónde está publicado? → ____________

---

## 2. Recepciones (libro de nacimientos)

📍 **Recepciones** (menú Clínica)

| # | Funcionalidad | 📍 Dónde | Qué nos falta | Mientras tanto | Prioridad |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 2.1 | **Formulario de recepción** | Recepciones → «Nueva recepción» | La **planilla de recepción en blanco** que hoy fotografía, para cotejar campo por campo. | Usamos las variables de **Ingreso** → Recepción y reanimación. | 🟡 |
| 2.2 | **Carga desde la foto** | Recepciones → «Cargar foto de la planilla» | Definir cómo se carga la foto: **transcripción asistida** (foto al lado del formulario, la escribe una persona) o **lectura automática** (OCR). | En la maqueta está simulada. | 🟡 |

**Preguntas**
- 2.1 ¿Nos mandás la planilla de recepción **en blanco**? → ____________
- 2.2 ¿Te sirve ver la foto al lado y transcribir? La lectura automática se equivoca con letra manuscrita y cada dato habría que confirmarlo igual. → ____________

---

## 3. Indicaciones y hoja de recetario 🔴

📍 Hoy las indicaciones están en **Ingreso** → Borrador del ingreso → bloque «Indicaciones». Arman la sección 6 del documento y la «Hoja de indicaciones (Word)», que es provisoria. Los textos se editan en **Configuración** → Plantillas de indicaciones.

Del Excel que mandó sale que la hoja del hospital es un **recetario diario**:
- **Encabezado:** paciente, Nº de caso, obra social, Nº de afiliado, pabellón, cama, edad, sexo, superficie corporal, peso y fecha.
- **Medicación:** 21 renglones con droga (elegida del vademécum), dosis, vía, intervalo, horarios del 1 al 24 y observación.
- **Resto de la hoja:** dieta, indicaciones de enfermería, esquema de insulina, diagnóstico, y firma del médico y de farmacia.

En el audio dijo que la quiere rehacer, agrupada en: **aportes y nutrición**, **cuidados UCI/UTI**, **medicación**, **respiratorio** y **exámenes**.

> ⚠️ **Antes de arrancar:** el Excel tenía cargados los datos de un paciente real. **Pedirle que los modelos los mande siempre en blanco.** No los guardamos en ningún lado.

### 3.1 Alcance: la decisión más grande

| Opción | Qué significa | 📍 Dónde quedaría | Tamaño |
| :--- | :--- | :--- | :--- |
| **A. Solo el ingreso** | Las indicaciones del ingreso (sección 6) se imprimen con el formato del recetario. Las de los días siguientes siguen en papel o en el Excel. | **Ingreso** → Borrador del ingreso → «Hoja de indicaciones», que reemplaza a la provisoria. | Chico |
| **B. Indicaciones diarias** | Cada día se hace una hoja nueva que copia la anterior. El médico la modifica y la firma, y farmacia la ve. Reemplaza el Excel. | 🆕 **Hospitalización y epicrisis** → pestaña «Indicaciones del día». La del ingreso sería la primera hoja. | Grande: un módulo nuevo, de varias semanas |

**Preguntas**
- ¿Querés que el sistema reemplace el recetario **de todos los días** (B) o solo el del ingreso (A)? → ____________
- Si es B: ¿quién arma la hoja de cada día (planta, guardia, residente)? ¿A qué hora se cierra? → ____________
- ¿La hoja nueva se arma **copiando la del día anterior**? → ____________

### 3.2 Medicación y vademécum

📍 🆕 El catálogo iría en **Configuración** → Catálogos cerrados → «Vademécum». Las drogas se elegirían en el bloque de medicación (6.3) de **Ingreso** → Borrador del ingreso → Indicaciones y, si es la opción B, también en «Indicaciones del día».

| # | Qué nos falta | Por qué importa |
| :--- | :--- | :--- |
| 3.2.1 | Saber si el **vademécum está actualizado** (él mismo dudó). | Trae 653 presentaciones de todo el hospital. |
| 3.2.2 | Un **vademécum de Neonatología**, o permiso para filtrar el del hospital. | La mayoría es de adultos (alprazolam, atorvastatina, óvulos…). |
| 3.2.3 | **Quién lo mantiene** (farmacia o el servicio) y cada cuánto se actualiza. | Se podría editar e importar desde Configuración, como los financiadores. |
| 3.2.4 | Las drogas neonatales que faltan. | No están, por ejemplo, poractant o beractant con su nombre, ni paracetamol IV. También tiene errores de tipeo (LEVETIRACETAN, LORAZEPAN…). |

**Preguntas**
- ¿Hablás con farmacia por un vademécum actualizado, idealmente ya filtrado para Neonatología? → ____________
- ¿Querés que **solo se pueda elegir** del vademécum, o también escribir una droga que no esté? → ____________

### 3.3 Dosis

📍 🆕 En cada renglón de medicación del bloque 6.3 (Ingreso) o de «Indicaciones del día».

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

📍 🆕 Las vías y la dieta irían en **Configuración** → Catálogos cerrados. Los horarios, en cada renglón de medicación. La dieta se elegiría en el bloque de aportes y nutrición (6.1) de las indicaciones.

**Preguntas**
- **Vías:** la tabla del Excel no tiene las **intratraqueal** (surfactante) ni los **catéteres umbilicales**. ¿Las agregamos? ¿Alguna otra? → ____________
- **Horarios 1 a 24:** ¿se marcan las horas de cada dosis, o alcanza con el intervalo («cada 8 h») y que el sistema proponga los horarios? → ____________
- **Dieta:** la lista del Excel tiene 39 productos, la mayoría de adultos. Faltan, por ejemplo, la **leche materna** o de banco y las fórmulas de término. ¿Nos pasás la lista de Neonatología? → ____________
- **Esquema de insulina:** ¿lo usan en Neonatología o es de la hoja general del hospital? → ____________

### 3.5 Encabezado y firmas

| Dato del recetario | ¿Lo tenemos? | 📍 De dónde sale / dónde iría |
| :--- | :--- | :--- |
| Nombre, Nº de caso (HC), sexo | Sí | **Ingreso** → Identificación y nacimiento |
| Obra social | Sí | **Ingreso** → Identificación y nacimiento → Financiador |
| Peso | Sí | **Ingreso** (al nacer) y **Hospitalización y epicrisis** → Nutrición y crecimiento → Crecimiento (el del día) |
| Edad | Sí, como días de vida | Cabecera del paciente |
| Diagnóstico | Sí | Diagnósticos de la ficha |
| **Nº de afiliado** | **No** | 🆕 **Ingreso** → Identificación y nacimiento, junto al financiador |
| **Pabellón y cama** | **No.** Las cunas son intercambiables, pero el recetario pide cama. | 🆕 **Hospitalización y epicrisis** → cabecera, junto al nivel |
| **Superficie corporal** | **No.** Se puede calcular con una fórmula publicada solo si hay **peso y talla** cargados. | 🆕 Calculada en el encabezado de la hoja |
| **Firma de farmacia** | **No** | 🆕 **Administración** → rol «Farmacia», si firma dentro del sistema |

**Preguntas**
- ¿Agregamos Nº de afiliado y cama a la ficha? ¿La cama la carga enfermería al ubicar al paciente? → ____________
- ¿Usan la superficie corporal en Neonatología? Si sí, ¿con qué fórmula? → ____________
- **Farmacia:** ¿firma dentro del sistema (sería un usuario nuevo) o sobre el papel impreso? → ____________

### 3.6 Textos de las indicaciones del ingreso

📍 Se ven en **Ingreso** → Borrador del ingreso → Indicaciones. Se editan en **Configuración** → Plantillas de indicaciones.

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

## 4. Neurología 🔴

📍 **Hospitalización y epicrisis** → pestaña **Neurológico**. Hoy tiene los bloques «Clínica neurológica» e «Hidrocefalia posthemorrágica» y la cronología «Neuroimagen». El resumen sale en la pestaña **Epicrisis y egreso**.

> **Actualización 22/12/2026:** el corte 3 ya está en la maqueta con estas propuestas, para que el médico las valide en pantalla. Se ajusta con sus respuestas.

| # | Funcionalidad | 📍 Dónde | Propuesta para confirmar | Respuesta |
| :--- | :--- | :--- | :--- | :--- |
| 4.1 | **Hipotermia terapéutica** (D27) | Neurológico → Clínica neurológica | Si es «Sí»: **duración** (completa 72 h / interrumpida antes de las 72 h + motivo) y **recalentamiento** (sin complicaciones / con convulsiones / con otras + detalle). Frase en el resumen: «Recibe hipotermia terapéutica durante 72 h según protocolo, con recalentamiento sin complicaciones». ¿Falta algo (hora de inicio, temperatura objetivo)? | ________ |
| 4.2 | **Hipotermia «solo en asfixia»** | Neurológico → Clínica neurológica | La pregunta se ve para todos los pacientes y la frase sale solo si la respuesta es «Sí». Así el sistema no decide quién tuvo asfixia. ¿Está bien? | ________ |
| 4.3 | **EEG, EEGa y VideoEEG** (D28) | Neurológico → cronología «Neuroimagen», que pasa a «Neuroimagen y electrofisiología» | Resultado: normal / alterado sin crisis eléctricas / con crisis eléctricas / pendiente + observaciones. ¿Son esas las opciones? | ________ |
| 4.4 | **Anticonvulsivantes** | Neurológico → Clínica neurológica, debajo de «Convulsiones» | Hasta 3, de esta lista: fenobarbital, levetiracetam, difenilhidantoína, lidocaína, benzodiacepina, otro. ¿Falta alguno? ¿Va la dosis? | ________ |
| 4.5 | **«Qué fármaco queda»** (D29) | Neurológico → Clínica neurológica | Campo «Anticonvulsivante al corte/egreso»: uno o más de los usados, «otro» o «ninguno». | ________ |
| 4.6 | **Nombre del diagnóstico** | Neurológico → bloque «Hidrocefalia posthemorrágica» | Pasa a **«Dilatación ventricular posthemorrágica»**. Si es «Sí»: punciones evacuadoras (cuántas) y tratamiento. | ________ |
| 4.7 | **Derivaciones** (D30) | Neurológico → mismo bloque, en «Tratamiento» | El mensaje repitió «ventrículo-externa». ¿La tercera es **ventrículo-peritoneal**? Lista: reservorio / ventrículo-externa / ventrículo-subgaleal / ventrículo-peritoneal, pudiendo marcar varias. | ________ |
| 4.8 | **Párrafo neurológico** | Epicrisis y egreso → epicrisis y resumen de internación | Este orden: hipotermia → electrofisiología → convulsiones y fármacos → neuroimágenes → hemorragia → dilatación, punciones y derivación. Solo lo registrado. | ________ |

---

## 5. Cardiovascular

📍 **Hospitalización y epicrisis** → pestaña **Cardiovascular** → cronología de evaluaciones (ecocardiogramas, ductus y DVA).

| # | Funcionalidad | Qué nos falta | Mientras tanto | Prioridad |
| :--- | :--- | :--- | :--- | :--- |
| 5.1 | **Días con drogas vasoactivas** (D19) | Saber si quiere registrar **inicio y fin** de cada droga, para contar los días. | Se informa «requirió DVA» y cuáles, sin días. | ⚪ |

**Pregunta:** ¿te importa el número de días con DVA en la epicrisis o en las estadísticas? → ____________

---

## 6. Egreso

📍 **Hospitalización y epicrisis** → pestaña **Epicrisis y egreso** → «Indicaciones al alta» → botón «Usar plantilla». El texto se edita en **Configuración** → Plantillas de indicaciones.

| # | Funcionalidad | Qué nos falta | Mientras tanto | Prioridad |
| :--- | :--- | :--- | :--- | :--- |
| 6.1 | **Plantilla de indicaciones al alta** (M8) | El **texto del servicio** (controles, vacunas, pesquisas, pautas de alarma…). | Texto de ejemplo «A confirmar» que precarga el egreso. | 🟡 |

**Pregunta:** ¿nos mandás el texto que hoy le dan a las familias al alta? → ____________

---

## 7. Preguntas generales

- ¿Hay alguna otra planilla en papel o Excel que usen y que el sistema debería reemplazar (balance, enfermería, pase de guardia)? ¿En qué sección la esperarías? → ____________
- ¿Quién más del servicio debería probar la maqueta antes de usarla de verdad? → ____________

---

## 8. Cierre: qué manda y para cuándo

| Material | 📍 Para | ¿Quién? | ¿Para cuándo? |
| :--- | :--- | :--- | :--- |
| Respuestas de neurología (§4) | Hospitalización y epicrisis → Neurológico | | |
| Decisión del recetario: ingreso o diario (§3.1) | Ingreso / 🆕 Indicaciones del día | | |
| Vademécum actualizado / de Neonatología (§3.2) | Configuración → Catálogos | | |
| Fuente de dosis, si va dosis por kilo (§3.3) | Indicaciones → medicación | | |
| Excel del recetario **propuesto**, en blanco (M1) | Hoja de indicaciones | | |
| Archivo de «+ Respiratorio» (M9) | Configuración → Plantillas de indicaciones | | |
| Textos de Ictericia y del alta (M8) | Configuración → Plantillas de indicaciones | | |
| Planilla de recepción en blanco (§2.1) | Recepciones | | |
| Incidencia local de sepsis precoz (§1.2) | Configuración → Datos institucionales | | |
| Lista de financiadores (§1.1) | Configuración → Catálogos cerrados | | |
