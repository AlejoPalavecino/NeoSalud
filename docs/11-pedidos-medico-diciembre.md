# 11 · Pedidos del médico (audios del 03/12/2026)

Ocho audios de WhatsApp del jefe de Neonatología, transcriptos localmente con Whisper (no salieron de la máquina). Este documento separa **qué dijo**, **qué hay hoy en la maqueta** y **qué hay que cambiar**. Todo cambio entra **primero en la maqueta** (`maqueta/`) para que el médico lo vea simulado; el producto (`src/`) se actualiza después, en otra tarea.

---

## 1. Transcripción depurada

Se corrigieron errores evidentes del reconocimiento de voz (entre corchetes, lo que se infiere).

| Audio | Duración | Contenido |
| :--- | :--- | :--- |
| 1 | 81 s | Tiene un protocolo propio de criterios UCI / UTI / básico, pero es largo. Prefiere que **el médico que categoriza elija el nivel** (UCI o UTI) y consulte el protocolo si duda. Sugiere que «si incluimos la IA» podría interpretar sola la categoría. **Tiene 12 cunas en total e intercambiables**: no importa el sector físico sino el nivel de cuidados que requiere. Un prematuro arranca en UCI, pasa mucho tiempo en UTI y termina en cuidados especiales; además entran pacientes por [ictericia] para fototerapia. Cuando él categoriza, el paciente tiene que aparecer en el nivel que corresponde, **sin importar la cantidad de cunas**. |
| 2 | 24 s | Los tipos de aislamiento (precauciones) son cuatro: **contacto, gotas, respiratorio y protector**. Protector es para inmunocomprometidos que no están infectados. |
| 3 | 15 s | El aislamiento **no es un sector**: cualquier paciente (UCI, UTI o básico) puede estar aislado. Es una indicación del paciente. |
| 4 | 63 s | Descargó la base y **trae muy pocas variables**: un listado de pacientes con poquitas columnas. Necesita **todas las variables**: días de UCI, de UTI y de cuidados básicos; días de ventilación mecánica, de [CPAP], de oxígeno; días de catéter venoso umbilical, de catéter arterial umbilical, de vías centrales percutáneas y de otros accesos centrales; días de antibióticos; si desarrolló displasia y de qué grado, enterocolitis, retinopatía, cardiopatía… «un montón de datos», que se pueden tomar «del modelo que te mandé». |
| 5 | 18 s | Mensaje personal. **Sin requerimientos.** |
| 6 | 33 s | Al terminar todo el ingreso médico, abajo van las **indicaciones** con **cuatro botones**: modelo UCI, modelo UTI, modelo básico y un botón **respiratorio**, que se agrega solo si el paciente tiene soporte respiratorio (puede estar en UCI, UTI 1 o UTI 2). |
| 7 | 18 s | Ya escribió el modelo de UCI y el respiratorio; después hará el de UTI y el básico. También podría haber otro, por ejemplo de [ictericia]. |
| 8 | 19 s | Falta incluir la **pestaña de Recepciones**: él sube la foto y se genera toda la base de recepción de nacimientos. No estaba en el sistema de referencia que mandó, pero es algo que necesita. «Es mucho más sencillo». |

---

## 2. Especificaciones

Cada pedido tiene un identificador (`PED-xx`), su situación actual en la maqueta y criterios de aceptación observables.

### PED-01 · Nivel de cuidados elegido por el médico, sin criterios automáticos

**Hoy:** el nivel se elige a mano en el ingreso rápido, en una cuna libre o con «Cambiar nivel de cuidados» (fecha y motivo). La guía todavía pregunta por «criterios de escalada y descenso».

**Cambio:**
- El nivel es **una decisión del médico**. No se sugiere ni se calcula (ADR-001: sin IA en el núcleo; ver §3).
- Junto al selector de nivel, un texto de ayuda: «Según el protocolo de categorización del servicio». Si se carga el protocolo en Configuración, un enlace «Ver protocolo» lo abre; si no, el enlace no aparece.
- Se sacan de la maqueta las preguntas sobre criterios de escalada (guía, «Guion de recorridos» y Configuración).

**Aceptación:** ningún flujo propone ni cambia el nivel sin que una persona lo elija; el motivo del cambio sigue siendo obligatorio y queda en el recorrido y la auditoría.

### PED-02 · 12 cunas intercambiables (la capacidad es del servicio, no del nivel)

**Hoy:** cada nivel tiene cunas propias (UCI 6, UTI 1 8, UTI 2 8, CE 6 = 28) marcadas «a confirmar»; el mapa muestra «n de 6» por nivel y cunas libres por nivel. La demo tiene unos 20 internados.

**Cambio:**
- La capacidad es **una sola: 12 cunas** para todo el servicio, editable en Configuración. Los niveles no tienen capacidad propia.
- Inicio: el KPI dice «Internados 10 · 2 cunas libres de 12». El **mapa agrupa a los pacientes por nivel** (UCI, UTI 1, UTI 2, Cuidados especiales) mostrando cuántos hay en cada uno, sin «n de capacidad» por nivel.
- Las cunas libres se muestran **una vez, aparte** («Cunas libres: 2») y abren el ingreso rápido, donde se elige el nivel.
- **Sobreocupación:** si hay más internados que cunas, el ingreso **no se bloquea**; Inicio muestra un aviso ámbar «Sobreocupación: 13 internados para 12 cunas» (decisión D2).
- Configuración: tabla de niveles sin columna «Cunas»; un solo campo «Cunas del servicio».
- Estadísticas: «internados por nivel» deja de decir «de N cunas»; se suma **ocupación del servicio** (internados / 12).

**Aceptación:** con la cohorte demo, la suma de internados no supera 12 salvo en un caso preparado para mostrar la sobreocupación; ningún texto muestra capacidad por nivel; cambiar las cunas a 14 en Configuración actualiza Inicio y Estadísticas.

### PED-03 · Aislamiento: cuatro tipos de precaución

**Hoy:** el aislamiento ya es una condición del paciente (no un sector), con tipo, motivo y fecha. Los tipos son `Contacto`, `Gotas`, `Aéreo`, `Contacto y gotas`.

**Cambio:**
- Tipos: **Contacto, Gotas, Respiratorio y Protector**. Se pueden **combinar** (casillas, al menos una), por ejemplo contacto + gotas. Desaparece «Contacto y gotas» como opción propia.
- «Protector» muestra la ayuda «Paciente inmunocomprometido sin infección»; el motivo sigue siendo texto libre (germen o causa).
- La insignia del mapa muestra los tipos abreviados (p. ej. «Aisl. contacto + gotas»).
- Estadísticas «aislamiento por tipo» cuenta cada tipo por separado (un paciente con dos tipos suma en ambos).

**Aceptación:** un paciente de cada nivel puede tener aislamiento; se puede indicar, cambiar de tipo y suspender, con auditoría; los datos guardados con los tipos viejos se migran al abrir la maqueta (`Aéreo` → Respiratorio, `Contacto y gotas` → Contacto + Gotas).

### PED-04 · Indicaciones al final del ingreso: modelos por nivel + respiratorio

**Hoy:** un desplegable «Perfil de indicaciones» con plantillas por patología (prematuro < 32 sem, sepsis, hijo de madre diabética, dificultad respiratoria, ictericia), editables en Configuración, que llenan la sección 6 del borrador.

**Cambio:**
- Al final de la ficha de ingreso, una sección **«Indicaciones»** con:
  - Tres botones **excluyentes** de modelo base: **UCI**, **UTI** (vale para UTI 1 y UTI 2) y **Básico** (cuidados especiales). Viene **preseleccionado el del nivel actual** del paciente y se puede cambiar.
  - Botones **complementarios** que se suman al modelo base: **Respiratorio** y **Ictericia** (este último, «A confirmar»).
  - **Respiratorio** se habilita solo si el paciente tiene soporte respiratorio registrado (cualquier modalidad distinta de aire ambiente en la recepción o en la línea respiratoria). Si no, queda deshabilitado con el motivo visible.
- El texto resultante es modelo base + complementos, en ese orden, y va a la sección «Indicaciones» del borrador (editable).
- Los textos son **plantillas del servicio**: hasta que el médico mande los suyos, cada una lleva un texto de ejemplo y la etiqueta **«A confirmar · texto pendiente del servicio»**. Se editan en Configuración → Plantillas de indicaciones.
- Las plantillas actuales por patología **no** se conservan: se reemplazan (decisión D4).

**Aceptación:** con un paciente en UTI 2 con CPAP, viene marcado «UTI», «Respiratorio» está habilitado y al marcarlo el borrador suma ese bloque; un paciente en CE en aire ambiente tiene «Respiratorio» deshabilitado; cambiar el modelo queda en la auditoría.

### PED-05 · Exportación con todas las variables

**Hoy:** la «Base maestra» trae **13 columnas** (id, hc, nombre, sexo, EG, peso, Fenton, trastorno hipertensivo, días de O₂, DBP Jensen, días-catéter, estado) y la vista previa de la hoja «Base» muestra 9. El CSV pseudonimizado trae 7. Esto es lo que vio el médico.

**Cambio:** una fila por paciente con **todas las variables del esquema** (ingreso, hospitalización, egreso) más las **derivadas**, generadas desde el esquema para que una variable nueva aparezca sola:

| Grupo | Columnas derivadas mínimas |
| :--- | :--- |
| Niveles | días en UCI, UTI 1, UTI 2, Cuidados especiales; cantidad de cambios de nivel; días de aislamiento y tipos |
| Respiratorio | días de VM (VMC + VAFO), VNI, CPAP, CNAF, cánula, O₂ total; O₂ al día 28 y a las 36 sem; surfactante; DBP sí/no y grado (Jensen y Bancalari) |
| Accesos | días de CVU, CAU, PICC (vía central percutánea) y otros accesos centrales; total de días-catéter |
| Infeccioso | sepsis precoz y tardía; episodios de IAAS; **días de antibióticos** (suma de los episodios) |
| Morbilidad | NEC y estadio de Bell; ROP (peor estadio, tratamiento); cardiopatía congénita; DAP y tratamiento; HIV y grado; LPV |
| Nutrición | días de parenteral; día de inicio enteral y de 100 cc/kg/día; alimentación al alta |
| Egreso | fecha, estadía total, condición, destino |

- Reglas de valores (las de la hoja «Cómo leer los valores»): **vacío = «Sin responder»**, «No aplica» explícito, nunca 0 ni «No» por defecto.
- La hoja «Base» de la vista previa muestra las primeras columnas de cada grupo y el total («142 columnas»).
- El CSV pseudonimizado trae las mismas variables clínicas, sin nombre, HC, DNI ni fechas exactas (fecha de nacimiento → año y mes).
- El diccionario de datos lista también las variables derivadas, con su fórmula en palabras.
- Pendiente: **el «modelo que te mandé»** (planilla de referencia del médico) — si se consigue, se contrastan sus columnas con esta lista y se agregan las que falten.

**Aceptación:** descargar la base maestra con la cohorte demo da una columna por variable del diccionario más las derivadas; para *Alma Ríos* los días por nivel suman su estadía; ninguna celda de un dato no registrado dice 0 ni «No».

### PED-06 · Recepciones: registro de todos los nacimientos

**Hoy:** no existe. La recepción y reanimación es una sección **dentro de la ficha de un paciente internado**.

**Cambio (para validar con el médico en la maqueta):**
- Nueva sección del menú **«Recepciones»**: el libro de recepción de nacimientos, con **todos los recién nacidos recibidos** (se internen o no).
- Lista con buscador y filtro por fecha y destino: fecha y hora, madre, sexo, EG, peso, Apgar 1/5, reanimación, destino (internación conjunta / UCI-UTI-CE / derivado / fallecido) y quién recibió.
- **Alta de una recepción** de dos maneras:
  1. **Formulario corto** con las variables de la sección «Recepción y reanimación» más las mínimas de identificación.
  2. **«Cargar foto de la planilla»**: muestra la imagen a la izquierda y el formulario a la derecha para transcribirla. En la maqueta es una **simulación** con una planilla de ejemplo ficticia, igual que la importación de documentos. Si en producción se lee la foto automáticamente es una decisión pendiente (§3).
- Si el destino es internación en Neo, el botón **«Internar»** crea el ingreso con lo ya cargado (dato único: la ficha lo muestra «tomado de Recepciones», no se vuelve a cargar).
- Estadísticas: nacimientos recibidos, % reanimación, % internados, distribución por EG y peso.

**Aceptación:** se puede registrar una recepción sin internar; «Internar» abre el ingreso con los datos de recepción leídos, sin duplicarlos; la demo trae al menos 25 recepciones del último mes, con varias que no se internaron.

### PED-07 · Casos de demo completos para recorrer todo el flujo

**Hoy:** 30 pacientes; los 8 casos guía están bastante completos, los 22 generados tienen pocas variables cargadas (el médico ve «muy pocas variables»), y la demo tiene unos 20 internados, más que las 12 cunas.

**Cambio:**
- **10 u 11 internados** (12 cunas) y el resto egresados, **todos con la ficha completa**: ingreso firmado (salvo los casos que muestran pendientes), recorrido de niveles con fechas y motivos, aislamiento cuando corresponda, líneas de tiempo respiratoria, de accesos, nutricional e infecciosa, ROP y quincenales en prematuros, egreso y epicrisis en los egresados.
- **Recorridos de punta a punta**, cada uno con un paciente que lo cuenta entero:

| Caso | Recorrido que muestra |
| :--- | :--- |
| Prematuro extremo (24–26 sem) | Recepción con reanimación → UCI con VMC y CVU/CAU → UTI 1 con CPAP y PICC → UTI 2 → CE → alta con DBP moderada, ROP tratada, días por nivel en la exportación. |
| Prematuro moderado (30–32 sem) | UTI 1 con CPAP → UTI 2 → CE → alta; sepsis tardía con antibióticos y aislamiento de contacto por germen multirresistente. |
| Término con sepsis precoz | Recepción con Kaiser → UTI 2 con antibióticos → alta. |
| Ictericia para fototerapia | Recepción sin reanimación → ingreso directo a CE con modelo «Básico» + «Ictericia» → alta corta. |
| Asfixia con hipotermia | Recepción con reanimación avanzada → UCI con VMC → descenso → alta. |
| Inmunocomprometido | Aislamiento **protector** sin infección. |
| Fallecido | UCI → fallecimiento con epicrisis de fallecido. |
| Recepción sin internación | Solo en Recepciones, destino internación conjunta. |
| Ingreso pendiente | Ingreso sin firmar y datos faltantes a propósito, para mostrar «Sin responder». |

- Los huecos de datos quedan **solo** en los casos que los muestran a propósito, y cada uno lo dice en el guion.
- Se actualiza el **«Guion de recorridos»** y `docs/guia-uso-maqueta.md` con estos casos.

**Aceptación:** cada pestaña de Hospitalización tiene al menos un paciente con datos para mostrar; la exportación de la demo no tiene columnas vacías en todos los pacientes; los 30+ casos siguen siendo ficticios y deterministas (misma semilla, mismo resultado).

---

## 3. Choques con reglas del proyecto

- **IA para categorizar (audio 1):** ADR-001 deja la IA fuera del núcleo. La propuesta es que el médico elija el nivel y tenga el protocolo a mano (PED-01). Si el servicio quiere una sugerencia automática, tiene que ser una **regla publicada y explícita** del protocolo, con tests, nunca un modelo de IA, y requiere decisión del usuario.
- **Foto de la planilla de recepciones (audio 8):** leer una foto automáticamente es OCR. En la maqueta se simula (PED-06). Para producción hay que decidir entre transcripción manual asistida (foto al lado del formulario) u OCR, y en ese caso si cuenta como IA según ADR-001.

## 4. Decisiones

D1–D4 **aprobadas por el usuario el 04/12/2026** con la opción indicada. D5–D7 dependen del médico; mientras tanto se usa contenido de ejemplo «A confirmar».

| # | Pregunta | Decisión |
| :--- | :--- | :--- |
| D1 | ¿Los niveles siguen siendo cuatro (UCI, UTI 1, UTI 2, Cuidados especiales) o el médico usa «Básico» como nombre? | **Aprobada:** mantener los cuatro y mostrar «Cuidados especiales (básico)». |
| D2 | Con más de 12 internados, ¿se avisa o se bloquea? | **Aprobada:** avisar, no bloquear. |
| D3 | ¿Los tipos de aislamiento se combinan? | **Aprobada:** casillas combinables. |
| D4 | ¿Se conservan las plantillas por patología además de los modelos por nivel? | **Aprobada:** reemplazarlas; «Ictericia» pasa a complemento. |
| D5 | ¿Qué es «el modelo que te mandé»? | Pedirlo al médico para cotejar columnas. |
| D6 | ¿Qué trae la planilla de recepción que fotografía? | Pedir una planilla en blanco; mientras, usar las variables de «Recepción y reanimación». |
| D7 | Textos de los modelos UCI y Respiratorio (ya escritos) y UTI / Básico (pendientes). | Pedirlos; mientras, texto de ejemplo con «A confirmar». |

Esto también responde en parte la tarea bloqueada `odd/tasks/producto-niveles-cuidado.md` TASK-004 (cunas reales y tipos de aislamiento). El producto se ajusta en una tarea posterior, una vez que el médico valide la maqueta.
