# Guía de uso de la maqueta · NeoSalud

La maqueta navegable sirve para **validar con el servicio de Neonatología** si las secciones, los datos y los flujos propuestos son los que necesitan. Todo es simulado: datos ficticios, flujos y animaciones. Nada se guarda fuera del navegador y no hay IA.

> **Objetivo de la reunión:** salir con respuestas concretas a cuatro preguntas. ¿Falta alguna variable que hoy registran a mano? ¿Sobra alguna? ¿El borrador dice algo que redactarían distinto? ¿Las tasas son las que informan a Jefatura?

---

## 1. Cómo abrirla

- **En línea:** https://alejopalavecino.github.io/NeoSalud/
- **En la computadora:** desde la raíz del proyecto, `python -m http.server 5180 --directory maqueta` y abrir http://localhost:5180. Si se abre `index.html` con doble clic, el navegador bloquea el guardado local.

En el pie del menú lateral hay dos utilidades:

- **Guion de recorridos:** el resumen de esta guía, para tener a mano durante la reunión.
- **Reiniciar maqueta:** vuelve a los **30 pacientes ficticios** iniciales y borra lo que se haya cargado en la demo.

### Cómo leer las pantallas

| Señal | Qué significa | Para qué sirve en la reunión |
| :--- | :--- | :--- |
| <kbd>A confirmar</kbd> (etiqueta ámbar) | Variable propuesta, tomada del sistema de referencia o de la práctica habitual. | Preguntar si hoy la registran. Si nadie la usa, se elimina. |
| Campo con borde punteado | Variable sin responder. | Mostrar que la app nunca completa datos por su cuenta. |
| Campo con marca teal «↳» | Pregunta que se abre solo por la respuesta anterior (rama). | Mostrar que, al cerrar la rama, lo cargado se descarta y queda auditado. |
| «12/20 completos» en cada sección | Avance de la carga en esa sección. | Detectar secciones que se completan poco en la práctica. |

---

## 2. Perfiles e ingreso a la maqueta (quién puede hacer qué)

Al abrir la maqueta aparece una pantalla con una tarjeta por usuario. Cada tarjeta dice qué puede hacer ese rol (✓) y qué no (—). Se entra con un clic; en producción será con usuario y contraseña. Para cambiar de perfil, tocar el nombre arriba a la derecha: cierra la sesión y vuelve a esta pantalla.

| Rol | Usuarios de la demo | Qué puede hacer |
| :--- | :--- | :--- |
| **Jefatura de Neonatología** | Dra. Carolina Méndez | Todo, incluida la **Administración** de usuarios y permisos. |
| **Neonatología de planta** | Dra. Elena Torres | Carga, firma, importación y exportación completa. |
| **Guardia médica** | Dr. Lucas Benítez | Carga, firma e importación. Sin exportación completa. |
| **Residencia** | Dra. Sofía Ruiz | Ingresa y carga; **no firma**. |
| **Enfermería** | Lic. Martín Vera, Lic. Ana Paz | Ingresa, carga e importa. **No firma**. |
| **Obstetricia** | Dra. Julia Ferreyra | Solo carga **Recepciones**. No ve historias ni interna. |
| **Dirección · solo consulta** | Dra. Paula Ibarra | Ve todo sin poder modificar nada. |

**Preguntar:** ¿estos roles representan a quienes van a usar el sistema? ¿Los residentes firman solos o con co-firma? ¿Enfermería carga las cronologías de soporte y accesos?

---

## 3. Recorrido por sección: qué mostrar y qué preguntar

### 3.1 Inicio: Mi guardia

El Inicio es la guardia del médico. Arriba, cuatro indicadores del mismo tamaño: pendientes para resolver (cuántos para firmar, completar y revisar), ocupación con cunas libres, bebés con soporte respiratorio según el último cambio registrado, y datos núcleo del ingreso sin responder.

**Mostrar:**

- **La bandeja de pendientes** (a la izquierda), agrupada en **Firmar**, **Completar** y **Revisar**. Un bebé puede aparecer en dos grupos, por ejemplo si tiene datos por completar y el ingreso sin firmar.
- **El panel de acción** (a la derecha) resuelve el pendiente elegido sin salir del Inicio, con la banda oscura del bebé arriba y «Abrir ficha» a un clic:
  - **Firmar ingreso o epicrisis:** muestra los mismos controles que la ficha (borrador generado, sin espacios _____, al día con los datos, SNOMED CT o ítems del egreso). Si se cumplen, se firma desde ahí; si no, ofrece abrir la ficha para prepararlo. Los datos núcleo sin responder no impiden firmar y quedan «Sin responder».
  - **Completar ingreso:** solo los datos núcleo que faltan, con los mismos controles que la ficha. Se guardan en la ficha apenas se cargan (dato único).
  - **Revisar:** explica qué falta en la cronología y la abre en la pestaña justa.
  - Al resolver un pendiente, el panel pasa solo al siguiente. «Saltar» lo deja para después. Con todo resuelto aparece «Guardia al día».
- **Actividad reciente:** plegada al final del Inicio, con lo último de la bitácora.
- **Los desplegables** de toda la maqueta tienen diseño propio: se abren con el mouse o el teclado (flechas, Enter, Esc), buscan cuando hay más de 6 opciones y siempre ofrecen «Sin responder».
- **Las 12 cunas del servicio** son intercambiables: el mapa agrupa a los internados por el nivel que eligió el médico (UCI, UTI 1, UTI 2, Cuidados especiales) y aparte muestra las **cunas libres** («3 de 12» en la demo). Una cuna libre abre el ingreso rápido y el nivel se elige ahí. Si hay más internados que cunas, la maqueta **avisa la sobreocupación sin bloquear** el ingreso. La cantidad de cunas se cambia en Configuración.
- En la historia del paciente, y también en la cabecera de **Hospitalización y epicrisis**, **Cambiar nivel de cuidados** pide fecha y motivo y lo deja en el recorrido (visible en el Resumen de Internación). Al lado está **Indicar aislamiento**. La cabecera muestra la **EG corregida** (EG al nacer + días de vida; «≈» si la EG no tiene días cargados) mientras el paciente está internado. Si en Configuración se carga el enlace al protocolo de niveles, aparece «Ver protocolo» junto al selector.
- **Indicar aislamiento** permite combinar **contacto, gotas, respiratorio y protector** (este último para el inmunocomprometido sin infección: *Thiago Fernández*). *Emilia Flores* está en aislamiento de contacto por KPC.

**Preguntar:** ¿qué quieren ver primero al empezar una guardia? ¿Cuál es el enlace al protocolo de niveles que usan?

**Resumen de cada bebé** (PED-44): en Inicio, lista de internados con un resumen de solo lectura y la hoja de paro, pensada para el celular.

### 3.2 Ingreso

**Ingreso rápido** en la misma página: solo el nombre es obligatorio y todo lo clínico queda «Sin responder». «Crear y seguir ingresando» deja el formulario listo para el próximo; «Crear y completar la ficha» abre la ficha completa. Al lado, las **fichas de ingreso** por completar o firmar y las firmadas, con buscador. El mismo ingreso rápido está en Inicio, en las cunas libres y en Hospitalización.

**Preguntar:** ¿con qué datos mínimos abren hoy un ingreso? ¿Quién completa la ficha y quién la firma?

### 3.3 Ficha de ingreso completa

Seis secciones que se pliegan: identificación y nacimiento, edad gestacional y antropometría, embarazo y antecedentes maternos, serologías, parto y recepción. El buscador de arriba encuentra variables sin importar tildes (probar «chagas» o «reanimacion»). Los recuadros de una misma fila quedan alineados aunque una etiqueta ocupe dos renglones.

**Mostrar (incluye las observaciones del médico, [docs/09](./09-plan-observaciones-ingreso.md)):**

1. **Identificación argentina:** DNI del RN (con «En trámite»), DNI materno, HC, **cobertura → financiador** (lista con buscador, editable en Configuración), **padre con nombre y apellido**, **pulsera del RN**, **procedencia intramuros → sector de origen** (sala de partos, internación conjunta, consultorio, guardia).
2. **Antropometría:** peso, talla y PC con Z-score y percentil en **Fenton 2025 e Intergrowth-21st** lado a lado; avisa si las dos referencias no coinciden en PEG/AEG/GEG.
3. **Patologías obstétricas (modelo Santa María):** 22 casillas más **HTA crónica**; «Sin patología» desmarca las demás. SHIE abre sus seis categorías, y SHIE o HTA crónica se agrupan en **«Trastornos hipertensivos del embarazo»** (*Sofía Benítez*). Diabetes, RPO / Infección ovular (corioamnionitis clínica e histológica, aun sin RPO), Embarazo múltiple y Otros abren su bloque. Marcar «Portadora de EGB» deja EGB = Positivo. Corticoides con «curso completo + refuerzo» y **medicación materna** en texto libre.
4. **Serologías:** se suman **HCV**, **CMV** (IgG+/IgM− · IgG− · IgG+/IgM+) y **otras** en texto libre.
5. **Calculadoras:** *Mateo Cabrera (38+4)* muestra **Kaiser** con la fórmula verificada contra la calculadora oficial (40 casos), las 4 categorías de antibióticos, la conducta para cada examen clínico y el botón **«Verificar en la calculadora oficial»**. *Alma Ríos (24+2, 640 g)* muestra **CRIB II** (EG 22–32 sem; el EB sale de **Gases en sangre**) y los dos predictores **Neocosur** (muerte, 500–1.500 g; HIC grave, 500–1.249 g) con los datos tomados de la ficha y el botón para calcularlos en neocosur.org.
6. **Recepción:** sin «asfixia perinatal» (pasa a diagnóstico P21); VPPI, CPAP, TET, masaje, adrenalina, FiO₂ y surfactante solo con «Reanimación: Sí»; **gases en sangre** (cordón o punción arterial/venosa) con pH, HCO₃ y EB. La hipotermia terapéutica está en Hospitalización → Neurológico.
7. **Diagnósticos:** **SNOMED CT obligatorio** y CIE-10 opcional; se busca por cualquiera de los dos códigos o por texto. Si no hay equivalente 1:1 (p. ej. P36.0) se pide el concepto a mano, y se pueden agregar conceptos SNOMED CT sin CIE-10. Sin SNOMED CT no se valida el ingreso.
8. **Indicaciones:** el modelo viene **preseleccionado por el nivel** (UCI, UTI o Básico) y se cambia con un clic; **Ictericia** es otro modelo, solo en cuidados básicos, y se elige a mano (*Juan Cruz Fernández*). Se le suma el complemento **Respiratorio** (siempre se puede elegir; con **Soporte a indicar** se elige naricera, CNAF, CPAP, CPAP ciclado, ventilación mecánica o alta frecuencia, o se deja el de la modalidad registrada, sin tocar la cronología respiratoria). Los modelos UCI, UTI y Básico traen el texto del servicio: bloques (FEN, enfermería, farmacología, exámenes) con «_____» para lo que hay que completar y alternativas separadas por «/». **Respiratorio** suma un solo bloque: el elegido o el de la modalidad actual; sin ninguno, deja la modalidad para completar. En el borrador los bloques van numerados **6.1 a 6.4** y Respiratorio es el **6.5** (los demás complementos siguen 6.6…); cada indicación lleva un guion, sin número. Para firmar no puede quedar ningún «_____»: se completa o se borra la línea. Junto a cada selector de nivel, **«Ver protocolo»** despliega la síntesis de niveles del protocolo del servicio.
9. **Borrador:** sin cobertura ni procedencia; antecedentes maternos (edad, fórmula, patologías, serologías, medicación), parto y recepción, antropometría con las dos referencias, **examen físico por sistema** (respiratorio, cardiovascular, abdomen, neurológico, genitales) y la sección «Indicaciones de ingreso · Modelo X + complementos».
10. **Desfasaje y enmienda:** en un ingreso firmado, cambiar una serología muestra qué cambió. El documento firmado no se toca: **Crear enmienda** pide un motivo y conserva la versión anterior.
11. **Descargar ingreso** (PED-20): el mismo texto en **PDF** (en la maqueta, la impresión del navegador) o **Word (.docx)**. Un borrador sale con «BORRADOR · SIN VALIDAR» en el encabezado y «_borrador» en el nombre del archivo (*Agustina Medina* después de «Generar borrador»); uno firmado sale tal cual (*Mateo Cabrera*). Cada descarga queda en la auditoría.
12. **Hoja de indicaciones** (PED-51 y 59): arranca con la sección «6. INDICACIONES» del ingreso, en el formato del servicio, y **se edita ahí mismo**. Donde hay una dosis por kilo, el botón «Usar 24 mg» pone la dosis final con el peso de trabajo; se elige la vía, el intervalo y los horarios (al marcar la primera toma se marcan las demás), y «Calcular el PHP con el peso» da los ml por hora. Arriba dice qué falta. Se guarda sola, sin cambiar el texto del ingreso, y se descarga en **PDF**, **Word** o **Excel**. Edita quien firma, con el bebé internado. Cada cambio y cada descarga quedan en la auditoría.

**Preguntar:**

- Recorrer las variables con etiqueta **A confirmar**: ¿las registran hoy? ¿Cuáles sobran?
- ¿Falta alguna variable que hoy anotan a mano?
- ¿La redacción del borrador es la que usan? ¿Las marcas «Sin responder» deben salir impresas o solo bloquear la firma?
- ¿Cargan el **SIP** (Sistema Informático Perinatal)? Si sí, conviene alinear las variables para no cargar dos veces.

### 3.4 Hospitalización y epicrisis

A la izquierda, los pacientes (internados, egresados o todos, con buscador); a la derecha, la cabecera del bebé y una pestaña por sistema: **Resumen, Respiratorio, Cardiovascular, Infeccioso, Nutrición y crecimiento, Prematurez y screening, Neurológico, Hematología, Metabólico, Accesos vasculares, Procedimientos y Epicrisis y egreso**. Cada pestaña muestra cuántas preguntas quedan sin responder. Incluye todo lo relevado del sistema de referencia (ver `docs/07-hospitalizacion-epicrisis-referencia.md`).

**Mostrar con *Alma Ríos (24+2)*,** que recorrió UCI → UTI 1 → UTI 2 → Cuidados especiales hasta el alta, con ROP, DBP y dos IAAS:

1. **Resumen:** una tarjeta por sistema con su estado y los datos clave.
2. **Respiratorio:** la línea de tiempo con su resumen calculado (días por modalidad, O₂ al día 28 y a las 36 semanas, **DBP Jensen y Bancalari**). «Agregar cambio» abre el formulario con el mosaico de 9 modalidades (BiPAP se discontinuó: solo aparece en cambios viejos que la tenían y suma como VNI); con cánula aparece el flujo, con VMC o VAFO aparece **«Óxido nítrico inhalado (iNO)»** y su dosis en ppm, y con «Fecha y hora» aparece la hora. Los días de iNO se cuentan en el resumen, la epicrisis y la exportación (*Agustina Medina*, asfixia en VMC con iNO 20 ppm). Guardar un cambio sin modalidad muestra el aviso con «Ir al cambio».
3. **Sí / No con un clic:** marcar «Neumotórax: Sí» abre «Requirió drenaje pleural»; volver a «No» lo descarta y queda en la auditoría.
4. **Nutrición y crecimiento:** en la línea nutricional, «Fórmula especial» pide el tipo (hidrolizado parcial, extenso o fórmula aminoacídica) y hay eventos de inicio y suspensión de **probióticos**. La **evaluación nutricional seriada** reúne los 5 controles fijos y los de cualquier otra fecha («Agregar control con otra fecha»), y calcula sola la ganancia de peso (g/kg/día y g/semana) y el crecimiento de talla y perímetro cefálico (PED-52).
5. **Prematurez y screening:** exámenes quincenales del día 15 al 120, con aviso cuando un control cae fuera de la ventana de ± 4 días; controles de ROP con el peor estadio calculado. **Abierta para todos** (PED-42): en un bebé de término los quincenales y la ROP se ofrecen como «Opcional» y no cuentan como pendientes. Suma la **pesquisa endocrino-metabólica** y su ampliada, las **EOA** y los **AABR**, con fecha y observaciones; en el egreso se leen, no se cargan (PED-53).
6. **Hematología:** primero **grupo y factor del RN y de la madre** y Coombs; después transfusiones; después **hiperbilirrubinemia** con fototerapia (simple o intensiva), exanguinotransfusión y gammaglobulina EV. Pasar «Hiperbilirrubinemia» a «No» descarta esas respuestas y queda en la auditoría.
7. **Infeccioso:** episodios de IAAS con germen y antibióticos de lista cerrada; ramas de **transmisión vertical** si la serología materna fue reactiva (*Mía Medina*, Chagas; *Julieta Herrera*, sífilis sin tratamiento materno).
8. **Diagnósticos por sistema:** Respiratorio, Cardiovascular, Infeccioso, Neurológico y Metabólico terminan con «Diagnósticos · <sistema>» y **«Agregar diagnóstico»**. Se elige del catálogo (toma CIE-10 y SNOMED CT) o se escribe como texto libre; las sugerencias solo abren el formulario precargado. Mostrar con *Agustina Medina* (hipertensión pulmonar, encefalopatía y convulsiones en texto libre). Agregar o quitar uno queda en la auditoría con su nombre, desactualiza la epicrisis y se exporta en «Diagnósticos por sistema».
9. **Cardiovascular:** «Cardiopatía congénita» se responde **una sola vez** arriba; debajo, la cronología «Evaluación cardiovascular» con «Agregar evento»: fecha, ecocardiograma, ductus (con «Sí» se abren tratamiento —ninguno, ibuprofeno, paracetamol, indometacina—, n.º de ciclo y cierre invasivo), alteración de la función ventricular, HTP y DVA (con cuáles). Pasar el ductus a «No» descarta el tratamiento y el ciclo con auditoría. Mostrar con *Facundo Aguirre*: 3 ecocardiogramas y 2 ciclos de ibuprofeno → la epicrisis dice «Ecocardiogramas: 3 | DAP: Sí (tratamiento: ibuprofeno; 2 ciclos…)»; *Alma Ríos* suma HTP con dopamina y milrinona. Los ciclos se cuentan por droga y número distintos; un tratamiento sin número no se cuenta como ciclo. Los días con DVA no se calculan (docs/12 D16, D17, D19). Un «Ecocardiograma: Sí» guardado antes pasa a un evento **sin fecha** con el ductus, la droga y el cierre que tenía.
10. **Neurológico:** «Convulsiones: Sí» abre hasta tres **anticonvulsivantes** y el que **queda al corte / egreso**; «Hipotermia terapéutica: Sí» abre duración (completa o interrumpida, con motivo) y recalentamiento. La cronología **«Neuroimagen y electrofisiología»** se carga con «Agregar estudio»: fecha, tipo (ecografía cerebral, resonancia magnética, tomografía de cráneo, **EEG, EEGa o VideoEEG**) y hallazgo (lista cerrada en ecografía, RMN y EEG; texto en TAC). Mostrar con *Agustina Medina* (asfixia: hipotermia, EEGa con crisis, fenobarbital) y *Alma Ríos* (HIV III, dilatación ventricular con 3 punciones, reservorio y derivación). Cambiar el tipo descarta el hallazgo anterior con auditoría. El peor hallazgo y los totales por tipo se calculan solos. Mostrar con *Facundo Aguirre*: 4 ecografías (HIV grado II en la segunda) y 1 RMN → la epicrisis dice «4 ecografías cerebrales (peor hallazgo: HIV grado II); 1 RMN». La **dilatación ventricular posthemorrágica** (antes «Hidrocefalia») se pregunta solo con al menos una ecografía, RMN o TAC, y con «Sí» abre punciones evacuadoras y tratamiento (se pueden marcar varios); si se borra el último estudio, la respuesta se descarta y queda en la auditoría. Una ecografía o RMN «realizada: Sí» guardada antes pasa a un estudio **sin fecha** con su hallazgo; «no realizada» queda como dato anterior (docs/12 D14, D15, D18, D20).
11. **Metabólico:** cronología «Alteraciones metabólicas» con «Agregar evento»: fecha, alteración (hipo/hipernatremia, hipo/hipercalcemia, hipo/hiperfosfatemia, hipo/hipermagnesemia, hipo/hiperglucemia), valor de laboratorio opcional y observaciones. «Hipoglucemia» pregunta bolo EV de dextrosa, aumento del flujo de glucosa y glucagón; «Hiperglucemia», si requirió insulina. Cambiar la alteración descarta esas respuestas y lo deja en la auditoría. Mostrar con *Guadalupe Herrera* (hipoglucemia, hiperglucemia con insulina e hiponatremia). Un «Hipoglucemia: Sí» guardado antes pasa a un evento **sin fecha** con aviso «Ir al evento» (la fecha no se inventa ni se exige al editarlo); un «No» queda como dato anterior y no dice nada de las otras alteraciones (docs/12 D14–D15).
12. **Epicrisis y egreso:** condición y destino; con *Fallecido* se abren causas, lugar y autopsia (*Bautista Silva*). Pesquisas (oximetría y reflejo rojo; las demás vienen de «Prematurez y screening») y vacunas. **Generar epicrisis** arma un texto corto **solo con lo positivo** (PED-57): lo que está sin responder o es «No» no sale, y un sistema sin nada para contar no aparece. Los resultados de estudios, pesquisas, vacunas y serologías salen aunque sean normales. Para verlo: *Emma Acosta*, cinco días por ictericia. Lo que falta cargar en Hospitalización se lista en la pantalla, con un enlace a cada pestaña, y no impide firmar. El **motivo de ingreso** copia el ingreso firmado (secciones 1 a 5, sin indicaciones) sin lo que quedó sin dato; sin ingreso firmado, arma un párrafo con lo registrado. **Indicaciones al alta** (PED-58) abre la plantilla del servicio, editable, con la hoja para entregar en Word o PDF; el texto es el mismo que toma la epicrisis. La plantilla se edita en Configuración (texto de ejemplo hasta recibir el del servicio). Con el paciente internado, **Descargar resumen de internación** arma el documento a una fecha de corte (hoy por defecto; los pacientes demo están al 22/11/2026 y los que cargues después usan la fecha real), sin condición al egreso ni indicaciones al alta, en PDF o Word, sin cambiar el estado ni la epicrisis (PED-19); este documento sigue marcando lo que falta.
13. **Hoja de paro** (PED-33, en validación): botón en la cabecera de cada internado, también en la ficha de ingreso. Calcula drogas, infusiones, tubo, catéteres, cardioversión y surfactante (Curosurf y Survanta) con el **peso de trabajo**, y se imprime en una hoja A4 con el logo. Hasta el día 7 es el peso al nacer; desde el día 8 lo define un médico en Nutrición o en la misma hoja, y si falta definirlo avisa (PED-47). Sin peso no calcula. Mostrar con *Thiago Fernández* y repasar las preguntas de docs/15 §5. **Actualizar el peso** desde la misma hoja guarda un control con fecha (PED-36). **Hoja de paro antes de nacer** (PED-35) está en Inicio y en Ingreso: pide nombre y peso fetal estimado, y no crea el paciente.
14. **Crecimiento** (PED-36 y 37): en Nutrición, debajo de la evaluación seriada, curvas de peso, talla y CC por EG corregida (aproximadas) y **Descargar resumen nutricional**. Mostrar con *Sofía Benítez*.
15. **Historial** (PED-45): botón en la cabecera, con los cambios guardados del paciente (la maqueta conserva los últimos 500 de todo el servicio). Eliminar un registro de una cronología pide el motivo.
16. **Documentos** (PED-41): ingreso, epicrisis, resumen e indicaciones salen con títulos, sangrías y membrete en pantalla, PDF y Word. Llevan el logo del Hospital Español; Jefatura lo puede cambiar en Configuración (PED-49). El ingreso lista los diagnósticos sin códigos (PED-54).

**Preguntar:** ¿registran por evento (cuando algo cambia) o día por día? ¿Usan los laboratorios quincenales del prematuro? ¿El orden de la epicrisis es el que usan? ¿Sobra o falta algo ahora que lleva solo lo positivo? ¿Qué pesquisas y vacunas controlan al alta? ¿Quién firma la epicrisis de un fallecido?

### 3.5 Importar datos

Dos pestañas:

- **Planilla Excel / CSV:** el lote de ejemplo muestra un alta nueva, una actualización verificada por **HC + sexo + fecha de nacimiento** y un conflicto bloqueado.
- **Documento PDF / Word** (A confirmar): procesar la *nota de sala de partos* de *Lucas Pereyra*. Se ve el texto con los fragmentos reconocidos, la regla usada, los conflictos con la ficha y la decisión campo por campo. No usa IA: son reglas de texto fijas.

**Preguntar:** ¿tienen planillas históricas para migrar? ¿Reciben derivaciones en PDF o Word? ¿Les sirve importar desde documentos o prefieren cargar a mano?

### 3.6 Tablero y Estadísticas

**Tablero** (PED-66) es para la gestión del servicio: 12 tarjetas (nacidos vivos, ingresos, ocupación, estancia, giro-cama, días de cuidados intensivos, de ARM y de vía central, mortalidad, reingresos) y paneles de nacimientos, flujo, cuidados, morbilidad, demanda, capacidad y resultados. Se elige mes, año o últimos 12 meses y se filtra por origen, edad gestacional y peso. Al tocar una tarjeta se ve mes a mes; al pie está cómo se calcula cada número. Sin semáforos, como pidió el servicio.

**Mostrar:** noviembre de 2026 y después «Últimos 12 meses». Tocar «Ocupación global» y cambiar las camas operativas en Configuración. Mostrar que la mortalidad neonatal dice «provisional» y que en Recepciones se carga el estado a los 28 días.
**Preguntar:** P29, P33 y P34 ([docs/17 §5](./17-hoja-editable-y-tablero.md)).

**Estadísticas** es para analizar. Arriba, los **filtros**: período de ingreso (todo, últimos 30 o 90 días, o fechas elegidas), desenlace, edad gestacional, peso, sector, sexo y procedencia. La cohorte resultante se ve siempre («Cohorte: 11 de 30 pacientes») y cada filtro activo aparece como un chip que se quita con un clic.

Siete secciones:

- **Resumen:** mortalidad sobre desenlace conocido, densidades por 1.000 días-catéter y días-ventilador, lactancia exclusiva al alta y la tabla de morbilidades con la separación **Dato / Fuera de riesgo / Sin dato**.
- **Población:** distribución por edad gestacional y peso, desenlace, sexo y procedencia, estadía de los egresados (media, mediana, mínima y máxima) e internados por sector.
- **Respiratorio:** quién recibió cada soporte, días acumulados y mediana; surfactante; clasificación de DBP de Jensen.
- **Infecciones:** sepsis precoz y tardía, IAAS por cuadro clínico, gérmenes y antibióticos más usados.
- **Nutrición:** hitos (parenteral, inicio enteral, 100 cc/kg/día), ganancia de peso a los 28 días, alimentación al alta, NEC y perforación.
- **Morbilidad por EG:** una tabla cruzada por grupo de edad gestacional (mortalidad, DBP, HIV III–IV, NEC, ROP grave, sepsis tardía y estadía).
- **Pacientes:** la lista de la cohorte; cada fila abre al bebé en Hospitalización y epicrisis y se descarga en CSV (sin nombres para los roles que no exportan datos identificados).

**Mostrar:** con la cohorte completa, las tasas con su denominador y la **ocupación del servicio** sobre las 12 cunas (Población). Filtrar por peso `< 1.500 g` y después sumar «Últimos 30 días». Abrir *Morbilidad por EG*.
**Preguntar:** ¿estas son las tasas que informan a Jefatura y Dirección? ¿Falta alguna (giro cama, mortalidad por franja de peso, hipotermia al ingreso)? ¿Qué población define el riesgo para HIV y DAP? ¿Qué cortes de período usan (mensual, anual)?

### 3.7 Exportación

**Mostrar:** el Excel maestro de **7 hojas**, con «Cómo leer los valores», «Tasas de morbilidad» y el **diccionario de datos**, que lista todas las variables con su estado (núcleo, a confirmar o derivada). El diccionario se descarga en CSV.

La **base maestra** y la **pseudonimizada** traen **todas las variables** (una columna por cada pregunta de las fichas, 201) más **67 derivadas**: días en UCI / UTI 1 / UTI 2 / CE, cambios de nivel, días por modalidad respiratoria (VM, VAFO, VNI, CPAP, CNAF, O₂), DBP, días de cada catéter, IAAS, días de antibióticos, ROP, nutrición, estadía. Vacío = sin responder; **NA** = no corresponde (rama cerrada o sección que no aplica). Nunca se completa con 0 ni «No». La pseudonimizada saca nombres, DNI, HC y hora de nacimiento y deja las fechas en mes/año.
**Preguntar:** ¿a quién le envían datos (red neonatal, Ministerio, comité de infecciones) y en qué formato?

> **Tip para la reunión:** descargar el diccionario CSV antes de empezar. Sirve como planilla de relevamiento: una fila por variable para marcar si se usa, si sobra o si falta algo.

### 3.8 Configuración y Administración

- **Configuración** (todos): «Mi perfil profesional» (el nombre y la matrícula con que se firma), datos institucionales, niveles de cuidado, **camas operativas con fecha de vigencia** (el Tablero calcula la ocupación con esas), catálogos y la descarga de una copia de seguridad. Con la jefatura, la **incidencia local de sepsis precoz** cambia el resultado de Kaiser.
- **Administración** (solo jefatura): **usuarios** (alta, edición, desactivar y reactivar), **roles y permisos** (una tabla de casillas que se aplica al instante) y la **bitácora de auditoría**. Para mostrarlo: quitarle «Firmar» a Guardia médica, entrar como *Dr. Lucas Benítez* y ver que «Validar ingreso» queda deshabilitado. La jefatura no puede quitarse la administración ni desactivarse a sí misma.

**Preguntar:** ¿quién da de alta a los usuarios? ¿Hace falta un rol más (por ejemplo, kinesiología o nutrición)? ¿Cuál es la incidencia de sepsis precoz del hospital? ¿Qué tiempo de cierre de sesión necesitan en las PC compartidas de guardia?

---

**Vademécum** (PED-34, lista de farmacia del hospital): Configuración → Catálogos cerrados → «Abrir y actualizar». Buscar, marcar los de Neonatología, agregar, editar o desactivar, y «Actualizar desde una lista» pegando filas de Excel. Modifica solo Jefatura.

### 3.9 Recepciones (libro de nacimientos)

Una sección propia con **todos los nacimientos** del hospital, se internen o no (la demo trae 2025 y 2026; arranca en los últimos 30 días y se cambia con el filtro de período). Arriba, indicadores de recepción (reanimación, internados, prematuros); abajo, la lista con buscador y filtro por destino (internación conjunta, neonatología, derivado).

**Mostrar:** «Nueva recepción» y la variante **«Pasar datos de una foto»**, que abre la cámara del celular o una imagen y la deja al lado del formulario, ampliable (PED-43). Pide de dónde es y admite **dos fotos** (PED-64): libro de partos, carnet perinatal o cartilla de sala de partos; en cada caso dice cómo conviene sacarla. La aplicación **no lee la foto**: se transcribe a mano, y sin datos no se guarda el renglón. Las fotos no se guardan. «Guardar y pasar otro renglón» las conserva. Probar solo con una planilla ficticia. «¿Requirió reanimación? Sí» abre VPPI, CPAP, TET, masaje y adrenalina. En un nacimiento con destino Neonatología, **«Internar»** crea el ingreso con los datos de la recepción: en la ficha quedan **leídos, «tomados de Recepciones»**, porque cada dato se carga una sola vez.

Entrar como *Dra. Julia Ferreyra* (Obstetricia, PED-55): ve solo esta sección y no puede internar.

En los nacidos hace 28 días o más, la columna **«A los 28 días»** deja anotar si el bebé está vivo: de ahí sale la mortalidad neonatal.

**Preguntar:** P34 y P35. ¿Obstetricia la va a cargar desde el celular? ¿La planilla en papel tiene más campos que estos? (Pedir una en blanco.)

### Casos de la demo

| Para mostrar | Paciente |
| --- | --- |
| Prematuro extremo que recorre los cuatro niveles hasta el alta | *Alma Ríos* (24+2), *Facundo Aguirre* (25+3, láser por ROP) |
| Sube y baja de nivel | *Guadalupe Herrera* (26+5): UCI → UTI 1 → UCI → UTI 1 |
| Prematuro moderado con sepsis tardía por KPC y aislamiento de contacto | *Emilia Flores* (31+3) |
| Aislamiento protector | *Thiago Fernández* (31+2) |
| Ictericia en cuidados especiales (Modelo Ictericia) | *Juan Cruz Fernández* (35+2) |
| Sífilis materna sin tratamiento | *Julieta Herrera* (37+2) |
| Asfixia con hipotermia terapéutica, ingreso pendiente | *Agustina Medina* (40+1) |
| Ingreso pendiente con datos por completar | *Lucas Pereyra* (35+6) |
| Fallecido | *Bautista Silva* (25+0) |
| Kaiser | *Mateo Cabrera* (38+4) |

Las fichas de la demo están completas (95 % de las preguntas que corresponden, en promedio): lo que queda «Sin responder» es a propósito (los ingresos pendientes) o no se haría en la práctica (Apgar a los 10 minutos con Apgar 5 normal). `node maqueta/tests/verificar-demo.js` lo comprueba.

---

## 4. Guion sugerido de 15 minutos

1. **0–2 · Perfiles e Inicio:** entrar como jefatura; las 12 cunas, los internados por nivel y las cunas libres. Abrir *Thiago Fernández* y mostrar el aislamiento protector; combinar dos precauciones en otro bebé.
2. **2–4 · Recepciones:** el libro de nacimientos, cargar una recepción con «foto de la planilla» e internar un nacimiento: los datos pasan a la ficha sin cargarse de nuevo.
3. **4–7 · Ingreso:** *Mateo Cabrera* (Kaiser) y *Alma Ríos* (CRIB II). En *Juan Cruz Fernández*, el Modelo Ictericia y el borrador. En *Agustina Medina*, generar el borrador y **editar la hoja de indicaciones**: usar una dosis propuesta, marcar un horario y descargar el PDF. Recorrer las etiquetas «A confirmar».
4. **7–10 · Hospitalización y epicrisis:** *Alma Ríos* → recorrido por los cuatro niveles, línea respiratoria, quincenales y ROP; generar la epicrisis. *Emma Acosta* → epicrisis corta (cinco días por ictericia) e **Indicaciones al alta**. *Emilia Flores* → sepsis por KPC. *Julieta Herrera* → sífilis.
5. **10–13 · Tablero, Estadísticas y exportación:** las 12 tarjetas y «Mortalidad neonatal» mes a mes; tasas con denominador; descargar la base maestra y mostrar los días por nivel, por modalidad respiratoria y por catéter.
6. **13–15 · Cierre:** volver a las cuatro preguntas y anotar las respuestas.

---

## 5. Lo que la maqueta no es

- **Kaiser usa la fórmula real** (verificada contra la calculadora oficial; `node maqueta/tests/verificar-calculadoras.js`). **Fenton, Intergrowth y CRIB II siguen siendo aproximados** (tablas de la maqueta) y **Neocosur se calcula en su página oficial** (el sistema arma los datos y registra el resultado). No usar para decisiones clínicas.
- **El catálogo tiene 39 diagnósticos** con su SNOMED CT verificado (edición internacional). En producción: catálogo completo de la OPS y edición en español de SNOMED CT.
- **La importación de documentos es una simulación** con dos documentos de ejemplo.
- **Los datos viven solo en el navegador** de quien la usa. No hay servidor, usuarios reales, contraseñas ni firma digital: el ingreso por perfil es una simulación.
