# Plan de diseño v3: observaciones del médico sobre el Ingreso

- **Fecha:** 2026-11-28 · **Estado:** implementado en la maqueta, con las respuestas del médico del 01/12/2026 (ver §13)
- **Origen:** devolución del médico del servicio sobre la ficha de Ingreso de la maqueta.
- **Archivos afectados:** `maqueta/schema.js` (campos y anidamientos), `maqueta/engine.js` (calculadoras y texto de ingreso), `maqueta/app.js` (pantallas), `maqueta/data.js` (catálogos y pacientes demo), `maqueta/styles.css` (alineación), `docs/guia-uso-maqueta.md`.

## 0. Principios que guían todos los cambios

1. **Cada dato se carga una sola vez.** Si el mismo dato aparece en dos apartados (por ejemplo, corioamnionitis o portadora de EGB), se carga en un solo lugar y en el otro se muestra como *dato leído* con la leyenda «tomado de …». Así el Kaiser y los scores no quedan con dos versiones del mismo dato.
2. **Lo anidado se abre solo con «Sí»**, pegado y sangrado bajo la pregunta que lo abrió. Si se cierra la rama, sus subcampos se descartan y queda en auditoría (ya funciona así).
3. **Los cálculos no inventan datos.** Si falta algo, el recuadro dice qué falta. Lo que es aproximado en la maqueta lo dice en pantalla.
4. **Sin IA en el núcleo** ([ADR-001](./adr/ADR-001-arquitectura-vps-sin-ia.md)). Los scores son fórmulas publicadas y se calculan localmente.

## 1. Respuesta a la duda del médico: «Exceso de base inicial»

Es el **exceso de base (EB, en mmol/L) del primer gas en sangre del recién nacido**, tomado en la primera hora de vida. No se pide por sí mismo: es una de las 5 variables del **score CRIB II** (EG, peso, sexo, temperatura al ingreso y EB). Por eso hoy aparece suelto en Identificación.

**Propuesta:** eliminarlo como campo suelto y tomarlo del nuevo recuadro **Gases en sangre** de Recepción (pH, HCO₃, EB), que pidió el propio médico. El CRIB II leerá el EB de ahí. Queda una pregunta para el médico: ¿el gas que se registra es el del cordón o el primero del RN? El CRIB II usa el del RN (ver §12, pregunta 5).

## 2. Identificación y nacimiento

| # | Pedido | Diseño |
| --- | --- | --- |
| 1 | Cobertura: nombre del financiador en un desplegable | `Cobertura` (Obra social · Prepaga · Sin cobertura) → anidado **Financiador**: desplegable con buscador, filtrado según el tipo elegido, más «Otro (escribir)». La lista se administra en *Configuración → Catálogos*. La maqueta trae una lista de ejemplo (IOMA, PAMI, OSDE, Swiss Medical, Galeno, OSECAC, Medifé, etc.) hasta que el servicio mande la suya. |
| 2 | Exceso de base | Ver §1: pasa a «Gases en sangre». |
| 3 | Padre: nombre y apellido | Se cambia la etiqueta a «Nombre y apellido del padre». |
| 4 | Pulsera solo del RN | «Pulsera de identificación del RN colocada» (Sí/No). Se quita la referencia a la madre. |
| 5 | Procedencia intramuros con anidamiento | `Procedencia = Intramuros` → **Sector de origen**: Sala de partos · Internación conjunta · Consultorio · Guardia. Las otras ramas (derivado → institución y traslado) siguen igual. |

Cobertura y procedencia **se siguen cargando** (sirven para estadísticas y exportación), pero **no van al texto de ingreso** (ver §9).

## 3. Antropometría: Fenton e Intergrowth-21st para peso, talla y PC

Hoy se calcula Fenton solo para el peso. Se amplía a:

```
┌ Antropometría al nacer ──────────────────────────────────────────────────────┐
│               │ Fenton 2025                 │ Intergrowth-21st              │
│ Peso   1.120 g│ Z −0,42 · P34 · AEG         │ Z −0,51 · P30 · AEG           │
│ Talla  37,0 cm│ Z −0,10 · P46               │ Z −0,22 · P41                 │
│ PC     26,5 cm│ Z  0,15 · P56               │ Z  0,05 · P52                 │
└──────────────────────────────────────────────────────────────────────────────┘
```

- **Dos columnas siempre visibles.** Fenton es lo que viene (Neocosur) e Intergrowth es lo que usa hoy el Ministerio de Salud; se muestran juntas para que se puedan comparar.
- **Clasificación PEG/AEG/GEG** por peso (P10/P90) en cada referencia. Si las dos referencias no coinciden (por ejemplo, PEG en una y AEG en la otra), se marca.
- **Alcance de Intergrowth:** el estándar de tamaño al nacer cubre 24+0 a 42+6 semanas (estándar de muy prematuros de 24 a 32+6 y estándar general de 33+0 en adelante). Fuera de ese rango se informa «fuera de rango de la referencia».
- **Maqueta:** se usan tablas aproximadas (media y DE por semana, como hoy con Fenton) y la pantalla lo dice. **Producción:** se cargan los coeficientes oficiales de cada referencia (LMS o tablas de centilos publicadas) y se validan contra las calculadoras oficiales con casos de prueba.
- Las curvas de crecimiento seriadas de Hospitalización (7 d, 14 d, 28 d, 36 sem, alta) usan el mismo motor, así que también tendrán las dos referencias.

## 4. Embarazo y antecedentes maternos

### 4.1 Corticoides antenatales
Opciones: Curso completo · **Curso completo + refuerzo** · Curso incompleto · No recibió · No aplica (término).

### 4.2 Patologías obstétricas (modelo Clínica Santa María)
Se reemplazan los campos sueltos (hipertensión, diabetes, etc.) por la **lista de casillas de la referencia**, con sus 22 ítems y en su mismo orden, tal como está relevada en [docs/06 §3.3](./06-auditoria-sistema-referencia.md):

Sin patología · SHIE · RCIU · Síntomas de parto prematuro · RPO · Infección ovular · Oligoamnios · Polihidroamnios · Metrorragia · Placenta previa · Anemia · ITU · Rh (−) sensibilizada · CIE · Diabetes (gestacional o mellitus) · Fertilización · Antibióticos maternos · Portadora de SGB · Malformación fetal por eco · Distress fetal por eco · Embarazo múltiple · Otros.

**Relevado en la demo de la referencia (28/11/2026), marcando cada casilla una por una:**

- Las casillas se muestran en una grilla de 3 columnas. **«Sin patología» es excluyente:** al marcarla se desmarcan las demás, y al marcar cualquier otra se desmarca «Sin patología».
- **Solo 5 casillas abren algo, en 4 bloques** (RPO e Infección ovular abren el mismo). Cada bloque aparece con título debajo de la grilla, en este orden:

| Casilla | Bloque que abre | Campos y opciones (literal) |
| --- | --- | --- |
| Diabetes (gestacional o mellitus) | **Diabetes materna** | *Tipo de diabetes materna:* Gestacional · Mellitus tipo 1 · Mellitus tipo 2 · Pregestacional no especificada · Desconocido — *Tratamiento de diabetes materna:* Dieta · Metformina · Insulina · Combinado · Otro · Desconocido — *HbA1c materna (%)*: número |
| RPO **o** Infección ovular (cualquiera de las dos) | **Rotura de membranas e infección ovular** | *Corioamnionitis clínica* y *Corioamnionitis histológica*, cada una: No · Sí · Desconocido · No aplica · No consignado |
| Embarazo múltiple | **Embarazo múltiple** | *Tipo de embarazo múltiple:* Gemelar · Triple · Cuádruple o más · Desconocido — *Corionicidad y amnionicidad:* Monocorial monoamniótico · Monocorial biamniótico · Bicorial biamniótico · No determinada — *Número total de recién nacidos*: número — *Orden de nacimiento*: número — *Discordancia de peso:* No · Sí · Desconocido · No aplica · No consignado |
| Otros | **Otra patología obstétrica** | *Especifique otra patología*: texto libre |

- **Las otras 16 casillas no abren nada** (SHIE, RCIU, Síntomas de parto prematuro, Oligoamnios, Polihidroamnios, Metrorragia, Placenta previa, Anemia, ITU, Rh (−) sensibilizada, CIE, Fertilización, Antibióticos maternos, Portadora de SGB, Malformación fetal por eco, Distress fetal por eco).
- Las **horas de bolsa rota** no dependen de RPO: son un campo suelto de Antecedentes obstétricos, igual que el estado de SGB y la profilaxis antibiótica intraparto.
- La referencia ya resuelve lo que señaló el médico: la corioamnionitis se abre también con «Infección ovular», sin RPO.

**Cómo se copia en NeoSalud:**
- La grilla, la exclusión de «Sin patología», los 4 bloques y sus opciones van tal cual (con tildes corregidas y «Sí/No» en botones, como en el resto de la maqueta).
- Se reemplazan los campos sueltos de la maqueta: *Diabetes materna* (Sí/No → tipo, tratamiento, HbA1c) y *Embarazo múltiple* (No/Gemelar/Triple → …) pasan a depender de su casilla. Se suma «Número total de recién nacidos», que hoy no está.
- **Lo que tenemos y la referencia no:** la maqueta hoy pide «Hipertensión en el embarazo» con tipo (HTA crónica, gestacional, preeclampsia, eclampsia/HELLP). La referencia tiene SHIE sin detalle. Propuesta: SHIE abre ese tipo, marcado «A confirmar» (pregunta 1).
- Las casillas **Portadora de SGB** y **Antibióticos maternos** se cruzan con «EGB» (serologías) y «Antibióticos intraparto» (Kaiser). Para que cada dato se cargue una vez: marcar la casilla completa «EGB = Positivo», y el desplegable de antibióticos del Kaiser se pide igual (es más específico).

### 4.3 Medicación materna
Campo de texto libre «Medicación materna» (varias líneas). Se copia tal cual al texto de ingreso.

## 5. Serologías y tamizajes maternos

| Nuevo | Opciones |
| --- | --- |
| **CMV (citomegalovirus)** | IgG + / IgM − · IgG − · IgG + / IgM + · No realizada |
| **HCV (hepatitis C)** | No reactiva · Reactiva · No realizada (igual que las demás) |
| **Otras serologías** | Texto libre (rubéola, parvovirus, etc.) |

Con CMV IgG+/IgM+ o HCV reactiva se agrega una sugerencia al texto de indicaciones (estudio del RN), igual que hoy con Chagas, VDRL, HIV y HBsAg. En Hospitalización → Infeccioso → Transmisión vertical se suman las dos filas de seguimiento (propuesta «A confirmar»).

## 6. Parto, corioamnionitis y Kaiser

### 6.1 Corioamnionitis
Como bien señala el médico, puede haber corioamnionitis sin rotura de membranas. Diseño:
- Se **carga** en el bloque «Rotura de membranas e infección ovular», que se abre con la casilla RPO **o** con Infección ovular: clínica / histológica separadas, igual que en la referencia.
- En el apartado Parto se **muestra leída** («tomado de Patologías obstétricas»), sin depender de la RPM.

### 6.2 Horas de bolsa rota
El Kaiser necesita la duración de la rotura de membranas **en todos los partos**, no solo en las RPM. Se pregunta siempre (para cesáreas con bolsa íntegra se registra 0). La casilla RPO de patologías obstétricas toma este mismo dato.

### 6.3 Antibióticos intraparto (opciones exactas del Kaiser)
- Antibióticos de amplio espectro > 4 h antes del nacimiento
- Antibióticos de amplio espectro 2–3,9 h antes del nacimiento
- Antibióticos específicos para EGB > 2 h antes del nacimiento
- Sin antibióticos o cualquier antibiótico < 2 h antes del nacimiento

(se muestra el texto en castellano con el original en inglés como ayuda, para que no haya dudas de equivalencia).

### 6.4 Cálculo del score de Kaiser
El recuadro arma los datos que pide la calculadora oficial tomándolos de campos anteriores: incidencia local (Configuración), EG, temperatura materna máxima, horas de bolsa rota, estado de EGB y antibióticos. Solo se agrega el estado clínico del RN.

**Sobre llevar los datos a la página oficial o usar IA:**

| Opción | Evaluación |
| --- | --- |
| Mandar los datos a la página oficial | Hasta donde sabemos, la página no ofrece forma de recibir datos precargados ni una API pública. No conviene depender de eso. |
| Que una IA «lea» la página y traiga el resultado | Descartada: el cálculo es una fórmula, no hace falta IA; además sería frágil y contradice ADR-001. |
| **Calcular localmente con la fórmula publicada + botón de verificación (recomendada)** | NeoSalud calcula con el modelo publicado y muestra un botón «Verificar en la calculadora oficial» que abre la página con un resumen de los valores listo para copiar. El médico puede registrar el resultado oficial al lado del calculado. |

⚠️ Importante: el cálculo actual de la maqueta es **ilustrativo** (multiplicadores aproximados, no la fórmula real). En este corte se reemplaza por el modelo publicado, y se valida con casos contra la página oficial antes de pasar a producción.

## 7. Recepción y reanimación

- **Se quita «Asfixia perinatal»** (es un diagnóstico de ingreso; va en Diagnósticos con CIE-10/SNOMED). «Hipotermia terapéutica» deja de depender de él y pasa a pregunta propia (pregunta 6).
- **Gases en sangre:** No / Sí → pH · HCO₃ (mmol/L) · EB (mmol/L) en una fila. El EB alimenta el CRIB II.
- **¿Requirió reanimación? = Sí** abre todo junto: VPPI · CPAP · TET (intubación) · Masaje cardíaco · Adrenalina (→ n.º de dosis) · FiO₂ máxima. CPAP deja de ser una pregunta suelta. (¿Surfactante en sala de partos también? pregunta 7.)
- **Scores de prematuro**, uno al lado del otro, aplican solo a **< 32 semanas o < 1.500 g** (umbral a confirmar, pregunta 4):
  - **CRIB II** (ya existe; se ajusta el umbral y toma el EB de gases).
  - **Score Neocosur** de riesgo de mortalidad / HIC. ⚠️ Necesitamos la publicación o la planilla con las variables y la fórmula exactas (pregunta 2). No vamos a inventar coeficientes: hasta tenerla, el recuadro muestra qué variables usa y «fórmula pendiente de validación».

## 8. Diagnósticos de ingreso: CIE-10 + SNOMED CT

- Cada diagnóstico se muestra con **dos códigos**: CIE-10 (estadística) y SNOMED CT (concepto clínico), por ejemplo: `P22.0 · 46775006 Síndrome de dificultad respiratoria del recién nacido`.
- El buscador encuentra por código de cualquiera de los dos o por texto. Al elegir un diagnóstico se completan ambos códigos desde una tabla de equivalencias; si un concepto SNOMED no tiene CIE-10 exacto, se pide elegirlo.
- **Maqueta:** subconjunto de unos 40 diagnósticos neonatales con su equivalencia, códigos verificados contra el navegador de SNOMED. **Producción:** edición en español de SNOMED CT y la tabla de equivalencias oficial (licencia a gestionar a través del Ministerio de Salud, a confirmar).

## 9. Texto de ingreso (borrador)

### 9.1 Qué entra y qué no
- **No entran:** cobertura, financiador, procedencia, traslado, SUMAR, pulsera.
- **Antecedentes maternos (en este orden):** edad materna · fórmula obstétrica · patologías obstétricas marcadas con su detalle · serologías y tamizajes (incluye CMV, HCV y otras) · medicación materna.
- **Anamnesis:** suma talla y PC con Z y percentil de Fenton e Intergrowth.

### 9.2 Examen físico separado por sistema
```
3. EXAMEN FÍSICO DE INGRESO
Temperatura · Peso · Talla · PC
Estado general y piel: _____
Respiratorio: _____
Cardiovascular: _____
Abdomen: _____
Neurológico: _____
Genitales: _____
```

### 9.3 Plantillas de indicaciones («perfil de indicaciones»)
- En la ficha de ingreso, encima del borrador, un desplegable **«Perfil de indicaciones»**: Sin plantilla · Prematuro < 32 sem · RN de término con riesgo de sepsis · Hijo de madre diabética · Dificultad respiratoria · … (las que arme el médico).
- Al elegir una plantilla, la sección 5 del borrador se llena con su texto, **editable**. Debajo se agregan las sugerencias automáticas (serologías reactivas, Kaiser) marcadas como sugerencias.
- Cambiar de plantilla con el texto ya editado pide confirmación (no se pisa lo escrito sin avisar).
- Las plantillas se administran en **Configuración → Plantillas de indicaciones** (crear, editar, ordenar, desactivar), solo para jefatura y quien tenga el permiso. Cada cambio queda en auditoría.
- La maqueta trae 4–5 plantillas **de ejemplo, rotuladas como tales**, para que el médico las reemplace por las suyas.

## 10. Alineación visual de los recuadros

**Causa:** en la grilla del formulario cada campo apila etiqueta, control y ayuda. Si una etiqueta ocupa dos renglones o un campo tiene texto de ayuda, su control queda más abajo que el del vecino.

**Arreglo general (para toda la app, no solo Ingreso):**
- Cada fila de la grilla se divide en tres franjas compartidas (etiqueta · control · ayuda) con *CSS subgrid*: los controles de una misma fila quedan siempre a la misma altura, aunque una etiqueta sea más larga.
- Altura única de 40 px para entradas, desplegables y botones Sí/No.
- Las unidades pasan dentro del control o al final de la etiqueta para acortar etiquetas.
- Se verifica con capturas automáticas de cada sección a 1440, 1024 y 390 px de ancho.

## 11. Plan de implementación

### 11.1 Cómo se avanza sin las respuestas del médico

Se implementa todo ahora. Donde falta una respuesta se toma una **decisión provisoria** que se cambia en una línea (una constante o una opción del esquema) y se marca «A confirmar» en pantalla. La única excepción es la fórmula del Neocosur, que no se inventa.

| Pregunta pendiente | Decisión provisoria | Dónde se cambia |
| --- | --- | --- |
| 1. Fórmula Neocosur | Recuadro con las variables y «fórmula pendiente de validación»; sin puntaje | `engine.js` (`calcNeocosur`) |
| 2. Umbral de los scores | «EG < 32+0 **o** peso < 1.500 g» (literal del médico) | Una sola constante en `engine.js`, que hoy está repetida con dos criterios distintos (≤ 32/≤ 1.500 en CRIB y < 32/≤ 1.500 en otro lado) |
| 3. Origen del gas | Campo «Muestra» (cordón arterial · cordón venoso · primer gas del RN), «A confirmar»; CRIB II usa el EB igual | `schema.js` |
| 4. Hipotermia terapéutica | Pregunta propia en Recepción | `schema.js` |
| 5. Surfactante en sala de partos | Anidado en «Reanimación: Sí» | `schema.js` |
| 6. Detalle de SHIE | SHIE abre el tipo de HTA, «A confirmar» | `schema.js` |
| 7. Financiadores | Lista de ejemplo editable en Configuración | `data.js` |
| 8. Referencia para PEG/AEG/GEG | El texto informa las dos | `engine.js` |
| 9. SNOMED CT obligatorio | Opcional (no bloquea validar) | Una bandera en `schema.js` |
| 10. Plantillas | 4–5 plantillas de ejemplo rotuladas | `data.js` |

### 11.2 Piezas de base (se hacen primero porque las usan varios cortes)

- **Esquema (`schema.js`):** 3 tipos de campo nuevos:
  - `checkgroup`: grilla de casillas con una opción excluyente (Patologías obstétricas).
  - `combo`: desplegable con buscador y «Otro (escribir)» (Financiador).
  - `readonly`: muestra un dato cargado en otro apartado con «tomado de …» (corioamnionitis en Parto, EGB).
- Dos condiciones nuevas en `showIf`: «la casilla X está marcada» y «cualquiera de varias» (RPO **o** Infección ovular). Así las ramas cerradas siguen descartando sus subcampos.
- **Grupos en una fila** (pH · HCO₃ · EB; peso · talla · PC).
- **Migración de datos:** se sube `STATE_VERSION` y se escribe una función que pasa los pacientes demo y lo guardado en el navegador al formato nuevo:
  - `asphyxia` → diagnóstico P21.
  - `baseExcess` → gases.
  - `diabetes`, `multiple` e `hypertension` → casillas.
  - antibióticos viejos → las 4 opciones del Kaiser.
  - `chorio` → clínica/histológica.

  Ningún dato se inventa: lo que no tiene equivalente queda «Sin responder».

### 11.3 Cortes

Un commit por corte, probado en el navegador con capturas. Al final de cada corte se revisa que los 30 pacientes demo abran sin errores y que el texto de ingreso se genere.

| # | Corte | Contenido | Archivos | Pendiente que usa provisorio |
| --- | --- | --- | --- | --- |
| 0 | **Base** | Tipos de campo nuevos, condiciones, grupos en fila, migración | schema, app, data | — |
| 1 | **Alineación + Identificación** | Subgrid y altura única de controles en toda la app · cobertura → financiador · padre (nombre y apellido) · pulsera del RN · procedencia intramuros → sector | styles, schema, data | 7 |
| 2 | **Antropometría** | Fenton para peso, talla y PC · Intergrowth-21st · tabla comparativa con alerta de discordancia · crecimiento seriado de Hospitalización con ambas referencias | engine, app | 8 |
| 3 | **Embarazo y serologías** | Corticoides + refuerzo · patologías obstétricas literal de Santa María · medicación materna · CMV, HCV, otras · seguimiento de CMV/HCV en Transmisión vertical | schema, engine, data | 6 |
| 4 | **Parto y Kaiser** | Corioamnionitis leída · horas de bolsa rota siempre · 4 opciones de antibióticos · modelo publicado del Kaiser · botón «Verificar en la calculadora oficial» con resumen copiable · campo para registrar el resultado oficial | schema, engine, app | — |
| 5 | **Recepción** | Sin asfixia · gases en sangre · reanimación anidada · hipotermia propia · CRIB II con EB de gases y umbral único · recuadro Neocosur sin fórmula | schema, engine, app | 1–5 |
| 6 | **Diagnósticos** | CIE-10 + SNOMED CT · búsqueda por ambos códigos y texto · ~40 diagnósticos neonatales con equivalencia verificada | data, app | 9 |
| 7 | **Texto e indicaciones** | Borrador sin cobertura ni procedencia · antecedentes maternos completos · examen físico por sistema · selector «Perfil de indicaciones» · administración de plantillas en Configuración con permiso y auditoría | engine, app, data | 10 |
| 8 | **Cierre** | Guía de uso de la maqueta (guion para mostrarle al médico), estado en docs/06, este documento | docs | — |

### 11.4 Verificación

- **Calculadoras:** casos de prueba con resultado esperado:
  - Kaiser contra la página oficial (5–6 combinaciones).
  - Fenton e Intergrowth contra las calculadoras oficiales en los extremos (24, 32, 40 semanas).
  - CRIB II contra la tabla publicada.

  Se dejan en un archivo de casos para repetirlos.
- **Visual:** capturas automáticas de cada sección del Ingreso a 1440, 1024 y 390 px, para comprobar la alineación.
- **Datos:** abrir cada paciente demo, cerrar y abrir ramas (comprobar que se descarten los subcampos y quede en auditoría), generar el borrador y validar.

### 11.5 Cuando lleguen las respuestas

Cada respuesta cambia una constante o una opción del esquema, más el texto «A confirmar». Lo único que suma trabajo real es la fórmula del Neocosur, que es un corte chico: la función, los casos de prueba y quitar el «pendiente».

## 12. Preguntas para el médico

1. **SHIE:** en la referencia no abre nada. ¿Mantenemos el detalle que ya tiene la maqueta (HTA crónica, gestacional, preeclampsia, eclampsia/HELLP) como anidamiento de SHIE? *(Los demás anidamientos de Santa María ya se relevaron en la demo; ver §4.2.)*
2. **Score Neocosur:** ¿cuál es exactamente? ¿Mortalidad, riesgo de HIC, o los dos? ¿Nos pasás la publicación o la planilla con las variables y la fórmula?
3. **Financiadores:** ¿nos pasás la lista de obras sociales y prepagas con las que trabaja el servicio? Cuando decís «efectores», ¿te referís a esos financiadores o a otra cosa?
4. **Umbral de CRIB II y Neocosur:** ¿«menor de 32 semanas **o** menor de 1.500 g» (alcanza con una de las dos)? ¿32+0 ya queda afuera?
5. **Gases en sangre:** ¿es el gas del cordón o el primero del RN? ¿Conviene agregar «Muestra: arterial de cordón · venosa de cordón · primer gas del RN»?
6. **Hipotermia terapéutica:** al quitar «asfixia», ¿la dejamos como pregunta propia en Recepción o va a Hospitalización → Neurológico?
7. **Surfactante en sala de partos:** ¿también va anidado dentro de reanimación = Sí?
8. **Texto de ingreso:** ¿la clasificación PEG/AEG/GEG se informa por Fenton, por Intergrowth o por las dos?
9. **SNOMED CT:** ¿obligatorio para validar el ingreso u opcional por ahora?
10. **Plantillas de indicaciones:** cuando las tengas, ¿nos las mandás en un Word con un título por cuadro clínico? Las cargamos tal cual.

## 13. Estado de implementación (28/11/2026)

### 13.1 Hecho

| Pedido | Dónde se ve |
| --- | --- |
| Alineación de recuadros (subgrid, altura única de 40 px) en toda la app | Todas las fichas |
| Cobertura → financiador con lista (editable en Configuración) · padre nombre y apellido · pulsera del RN · procedencia intramuros → sector | Ingreso → Identificación |
| Fenton 2025 e Intergrowth-21st para peso, talla y PC, con aviso de discordancia | Ingreso → Edad gestacional y antropometría |
| Corticoides + refuerzo · patologías obstétricas literales de Santa María con sus 4 bloques · medicación materna | Ingreso → Embarazo |
| HCV, CMV y otras serologías (+ seguimiento de CMV/HCV en Transmisión vertical) | Ingreso → Serologías; Hospitalización → Infeccioso |
| Corioamnionitis desde patologías (también sin RPO), leída en Parto · horas de bolsa rota siempre · 4 categorías de antibióticos | Ingreso → Parto |
| **Kaiser con la fórmula real** (2017 y 2024), conducta por examen, resumen para la calculadora oficial y registro del resultado oficial. Verificado con 40 casos de la página oficial (`maqueta/tests/kaiser-casos.json`) | Ingreso → Recepción; Configuración (versión e incidencia) |
| Sin asfixia perinatal (migrada a diagnóstico P21) · gases en sangre (pH, HCO₃, EB → CRIB II) · reanimación anidada · hipotermia propia | Ingreso → Recepción |
| CIE-10 + SNOMED CT (39 diagnósticos; 36 con SNOMED verificado en la edición internacional 2026-07-01; 3 sin equivalente 1:1 se asignan a mano) | Ingreso → Diagnósticos |
| Texto de ingreso sin cobertura ni procedencia, antecedentes maternos completos, examen físico por sistema | Borrador de ingreso |
| Perfil de indicaciones (5 plantillas de ejemplo) + administración de plantillas | Ingreso → Borrador; Configuración |

### 13.2 Respuestas del médico (01/12/2026) e implementación

1. **Neocosur:** se usan los dos predictores oficiales, **muerte** (neocosur.org/predictor-muerte) y **HIC grave** (neocosur.org/predictor-hic). El modelo no está disponible, así que el sistema reúne los datos que pide cada página, tomados de la ficha y con su origen, abre la página oficial y permite registrar el score obtenido (0 a 1). Se suma la pregunta «Malformación congénita con riesgo vital», que pide el predictor de muerte.
2. **Cuándo aplica cada score:** CRIB II, EG de 22 a 32 semanas, sin límite de peso. Neocosur muerte, peso de 500 a 1.500 g. Neocosur HIC, peso de 500 a 1.249 g. Cada recuadro muestra su propio criterio.
3. **Gases:** muestra de cordón o por punción; si es punción, arterial o venosa.
4. **Hipotermia terapéutica:** sale de Recepción y pasa a Hospitalización → Neurológico (también en la epicrisis).
5. **Surfactante en sala de partos:** dentro de «Reanimación: Sí», confirmado.
6. **SHIE:** hipertensión gestacional, preeclampsia sin criterios de gravedad, preeclampsia con criterios de gravedad, eclampsia, síndrome HELLP y HTA crónica con preeclampsia sobreagregada. La **HTA crónica** es una casilla aparte. Ambas se agrupan en el dato derivado **«Trastornos hipertensivos del embarazo»**, que aparece en la ficha, en el texto de ingreso, en el diccionario y en la exportación.
7. **Financiadores:** el médico manda la lista. Sigue la lista de ejemplo.
8. **PEG/AEG/GEG:** se informa según ambos criterios (Fenton e Intergrowth), confirmado.
9. **SNOMED CT obligatorio, CIE-10 opcional:** no se puede validar el ingreso si un diagnóstico no tiene SNOMED CT. Se pueden cargar diagnósticos solo con SNOMED CT, sin código CIE-10.
10. **Plantillas de indicaciones:** el médico las manda. Siguen las de ejemplo.

**Quedan pendientes:** la lista de financiadores (7) y las plantillas de indicaciones (10).

### 13.3 Sigue siendo aproximado en la maqueta

- Tablas de Fenton e Intergrowth (media y DE por semana): en producción, coeficientes oficiales.
- CRIB II (puntaje aditivo): en producción, la tabla publicada (Parry 2003), que además define qué combinaciones de EG, peso y sexo son válidas.
