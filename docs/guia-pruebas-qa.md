# Guía de pruebas (QA / QC) en una computadora local

Cómo probar NeoSalud a fondo en una PC personal antes de la puesta en producción (etapa 7): cargar datos, ver cómo cambian los cálculos, comprobar que se guardan y anotar lo que falta o anda mal.

> ⚠️ **Solo datos ficticios.** Nada de nombres, HC ni DNI de pacientes reales, tampoco «para probar». La instalación local no tiene las protecciones de producción.

Estado al 02/12/2026: etapas 0 a 6 terminadas ([roadmap](./roadmap.md)). La etapa 7 (VPS, HTTPS, copias de seguridad, usuarios reales) todavía no está.

---

## 1. Preparar el entorno

1. Instalar y levantar el sistema siguiendo la [guía de instalación local](./guia-instalacion-local.md) (Docker Desktop, `git clone`, `docker compose up --build`).
2. Cargar en el teléfono el código de demostración del 2FA (QR en la misma guía).
3. Entrar en **http://localhost:3000** con `jefatura` y contraseña `NeoSalud.demo.2026`.

El sistema arranca con los **30 pacientes ficticios de la maqueta** y 8 usuarios de prueba (uno por rol).

### Comandos útiles

Se escriben en una terminal, dentro de la carpeta `NeoSalud`.

| Para qué | Comando |
| :--- | :--- |
| Prender | `docker compose up -d` (sin `-d` deja la terminal mostrando lo que pasa) |
| Apagar, **conservando** los datos | `docker compose down` |
| Borrar todo y volver a los 30 pacientes ficticios | `docker compose down -v` y después `docker compose up -d` |
| Bajar una versión nueva del sistema | `git pull` y después `docker compose up -d --build` |
| Ver qué está pasando (errores incluidos) | `docker compose logs -f app` |
| Ver si todo está en marcha | `docker compose ps` (los tres servicios en `Up` / `healthy`) |

Conviene tener **dos navegadores** (o una ventana normal y una de incógnito) para probar dos usuarios a la vez.

---

## 2. Cómo anotar lo que se encuentra

Una fila por hallazgo, en una planilla o en un documento compartido. Si algo pasa una sola vez, anotarlo igual y marcar «no se repitió».

| Campo | Qué poner |
| :--- | :--- |
| N° | 1, 2, 3… |
| Pantalla | Por ejemplo «Ficha de ingreso › Recepción» |
| Usuario / rol | `guardia`, `enfermeria`… |
| Pasos | Qué se hizo, en orden, con los datos usados |
| Esperado | Qué tendría que haber pasado |
| Obtenido | Qué pasó (texto exacto del mensaje de error, si hubo) |
| Gravedad | **Crítico** (dato clínico mal, se pierde información, se ve lo que no corresponde) · **Alto** (no se puede completar una tarea) · **Medio** (se puede, con un rodeo) · **Bajo** (texto, diseño, comodidad) |
| Captura | Imagen de la pantalla |
| Tipo | Error · Falta algo · Sugerencia · Duda clínica |

Las dudas clínicas (definiciones, cortes, fórmulas) van aparte para el médico. **No** se corrigen en el código sin una fuente.

---

## 3. Plan de pruebas

Marcar cada punto como ✅ (anda como se espera), ❌ (anotar hallazgo) o ➖ (no se probó). Los recorridos de [docs/02](./02-secciones-y-recorridos.md) son la referencia de cómo tiene que funcionar; la [maqueta](https://alejopalavecino.github.io/NeoSalud/) sirve para comparar pantalla por pantalla.

### 3.1 Persistencia: los datos no se pierden

| # | Prueba | Resultado esperado |
| :--- | :--- | :--- |
| P1 | Hacer un ingreso rápido, completar varios campos, cerrar el navegador y volver a entrar | Todo sigue cargado |
| P2 | Con datos cargados: `docker compose down`, después `docker compose up -d` | Todo sigue cargado (pacientes, fichas, cronologías, documentos firmados, auditoría) |
| P3 | Apagar y prender la computadora, y levantar el sistema | Igual que P2 |
| P4 | Cargar un campo y cerrar la pestaña enseguida (antes de que diga «Guardado») | Anotar si se perdió. El guardado es automático, pero puede tardar un instante |
| P5 | `docker compose down -v` y `docker compose up -d` | Vuelve al estado inicial (30 pacientes ficticios). Es la forma de empezar de cero |

### 3.2 Acceso y seguridad

| # | Prueba | Resultado esperado |
| :--- | :--- | :--- |
| A1 | Entrar con cada usuario de prueba | Cada rol ve su menú (tabla de la guía de instalación) |
| A2 | Con `direccion`, abrir la ficha de un paciente | Ve los datos y no puede modificarlos |
| A3 | Con `admin`, intentar abrir un paciente escribiendo la dirección (`/pacientes/NEO-2026-000001/ingreso`) | No accede a datos clínicos |
| A4 | Con `residente`, intentar firmar un ingreso | El botón de firma no está habilitado |
| A5 | Contraseña equivocada 5 veces | Usuario bloqueado 15 minutos |
| A6 | Código del teléfono equivocado o vencido | No entra |
| A7 | Dejar la sesión quieta más de 30 minutos | Pide volver a entrar |
| A8 | Primer ingreso con `nuevo` | Pide configurar su propio 2FA, guarda códigos de recuperación y obliga a cambiar la contraseña |
| A9 | Mi cuenta › Sesiones abiertas: cerrar la sesión del otro navegador | El otro navegador queda afuera |
| A10 | Administración › Auditoría (con `jefatura`) después de hacer cambios | Cada acción figura con usuario, fecha y detalle |

### 3.3 Inicio y censo

| # | Prueba | Resultado esperado |
| :--- | :--- | :--- |
| C1 | Indicadores de Inicio contra el mapa de cunas | Los números coinciden con lo que se ve en el mapa |
| C2 | Tocar una cuna libre y hacer un ingreso rápido solo con el nombre | Se crea con ID `NEO-2026-NNNNNN`; todo lo demás queda «Sin responder» (no «normal» ni 0) |
| C3 | Cambio de nivel de cuidados de un paciente (probar sin motivo) | Sin motivo no se registra; con motivo cambia de nivel y el recorrido muestra fecha, motivo y si fue escalada o descenso |
| C3b | Indicar y suspender aislamiento | La cuna y el encabezado muestran «Aislamiento: tipo»; el nivel no cambia; queda en auditoría |
| C4 | Buscador de pacientes con y sin tildes | Encuentra igual |
| C5 | Inicio en el teléfono (o achicando la ventana) | Se puede usar sin desarmarse |

### 3.4 Ficha de ingreso (paso 1)

| # | Prueba | Resultado esperado |
| :--- | :--- | :--- |
| I1 | Completar las 6 secciones de un paciente nuevo | Cada sección muestra su avance y se guarda sola |
| I2 | Abrir una rama (por ejemplo «Multípara» con su detalle), cargarla y después cerrarla | El detalle se descarta y queda en la auditoría; no aparece en el borrador ni en las exportaciones |
| I3 | Cargar valores fuera de rango (EG 50 semanas, peso 100 g) | El sistema no los acepta y explica por qué |
| I4 | Calculadoras: Kaiser y Neocosur con datos completos e incompletos | Con datos incompletos dice qué falta; nunca supone valores |
| I5 | Fenton, INTERGROWTH ≥ 33 semanas y CRIB II | Indican que esperan datos oficiales (es lo esperado por ahora) |
| I6 | Diagnósticos: buscar por nombre y elegir con SNOMED CT y CIE-10 | Quedan en el borrador |
| I7 | Generar el borrador, cambiar un dato de la ficha y volver | Avisa que el borrador quedó desfasado |
| I8 | Firmar con contraseña y código del teléfono | Queda «validado por …» con fecha; el PDF se descarga |
| I9 | Intentar modificar lo firmado | No se puede; solo se enmienda con motivo y queda la versión anterior |
| I10 | Dos navegadores, mismo paciente y misma sección: guardar en uno y después en el otro | El segundo recibe el aviso «Otra persona guardó antes»; no se pisa en silencio |

### 3.5 Internación (paso 2) y Hospitalización

| # | Prueba | Resultado esperado |
| :--- | :--- | :--- |
| H1 | Cargar registros en cada una de las 7 cronologías (respiratorio, nutrición, catéteres, etc.) | Totales y días de soporte se recalculan al instante |
| H2 | Registros con fechas superpuestas, en el futuro o anteriores al nacimiento | El sistema no los acepta o avisa con «Ir al registro». Anotar cualquier caso que pase sin aviso |
| H3 | Marcar cobertura «completa al corte» | Cambian los avisos y lo que cuenta como «dato pendiente» |
| H4 | Prematuro < 32 semanas: cargar soporte respiratorio hasta las 36 semanas | Se calcula la DBP (clasificación Jensen) |
| H5 | Evaluación nutricional y exámenes quincenales | Velocidad de crecimiento calculada desde el último control que trae cada medida; aviso fuera de la ventana |
| H6 | Pestaña marcada «no aplica» | Sale del avance y de las preguntas pendientes |
| H7 | Comparar la prematura de 24+2 semanas / 640 g con la maqueta | Mismos resúmenes |

### 3.6 Egreso y epicrisis (paso 3)

| # | Prueba | Resultado esperado |
| :--- | :--- | :--- |
| E1 | Abrir el egreso de un internado | Dice que falta fecha y condición al egreso |
| E2 | Completar egreso y generar la epicrisis | El texto toma los datos de toda la internación; lo no registrado aparece como espacio a completar (`_____`) |
| E3 | Editar a mano, cambiar un dato de la ficha y volver | Avisa desfasaje; regenerar conserva las notas a mano |
| E4 | Firmar la epicrisis | Paciente «Egresado» (o «Fallecido»); la cuna queda libre en Inicio |
| E5 | Enmendar con motivo | Nueva versión; la anterior queda en el historial |

### 3.7 Estadísticas

| # | Prueba | Resultado esperado |
| :--- | :--- | :--- |
| S1 | Anotar una tasa (por ejemplo NEC), cargar un caso nuevo de NEC en un paciente y volver | La tasa cambia en uno, y el denominador también si el paciente no tenía el dato |
| S2 | Filtros combinados (período + peso + sexo) y quitar con los chips | La cohorte y las cifras cambian; «Cohorte: N de M» coincide con la pestaña Pacientes |
| S3 | Cada tasa | Dice sobre cuántos bebés se calcula y separa «fuera de riesgo» de «dato pendiente» |
| S4 | Pestaña Pacientes: tocar una fila | Abre el paciente en Hospitalización |
| S5 | Bajar el CSV de la cohorte con `planta` y con `direccion` | `direccion` lo recibe sin nombres (con seudónimo) |

### 3.8 Exportar

| # | Prueba | Resultado esperado |
| :--- | :--- | :--- |
| X1 | Bajar el Excel Maestro y abrirlo en Excel o LibreOffice | 7 hojas, iguales a la vista previa |
| X2 | Comparar la hoja de tasas con Estadísticas sin filtros | Mismas cifras |
| X3 | CSV pseudonimizado | Sin nombre, HC ni código NEO |
| X4 | Con `direccion` | Solo puede bajar lo que no identifica |
| X5 | Hoja «Errores y deuda de registro» | Lista lo que falta cargar con la acción sugerida |

### 3.9 Importar

Bajar la plantilla desde **Importar datos** y completarla con datos ficticios.

| # | Prueba | Resultado esperado |
| :--- | :--- | :--- |
| M1 | Planilla con 3 o 4 pacientes nuevos | Filas «Nuevo ingreso»; al aprobar y confirmar aparecen en Inicio como ingreso incompleto |
| M2 | Fila con HC `HC-91355`, sexo `M`, nacimiento `22/11/2026` y una edad materna | «Actualización» con el cambio «archivo → valor actual»; al confirmar, la ficha lo muestra |
| M3 | Misma HC con otro sexo o fecha de nacimiento | «Bloqueado 3-ID»; no se puede aprobar |
| M4 | Fechas mal escritas, EG fuera de rango, HC repetida, sin nombre | «Con errores», con el motivo de cada uno |
| M5 | Subir un `.csv`, un `.docx` o un Excel dañado | Rechazado con mensaje claro |
| M6 | Aprobar, cambiar el dato a mano en la ficha y recién después confirmar | Esa fila no se aplica: avisa que la ficha cambió desde la revisión |
| M7 | Descartar un lote | No se guarda nada |

### 3.10 Configuración y administración

| # | Prueba | Resultado esperado |
| :--- | :--- | :--- |
| G1 | Cambiar las cunas de un nivel de cuidados | El mapa de cunas lo refleja |
| G2 | Financiadores y plantillas de indicaciones | Aparecen al completar la ficha |
| G3 | Alta de un usuario nuevo con `jefatura` y primer ingreso | Contraseña temporal, 2FA propio y cambio de contraseña |
| G4 | Cambiar permisos de un rol | El menú de ese rol cambia |

### 3.11 Uso real (lo que no mide un test automático)

- ¿Cuánto tarda un ingreso completo de punta a punta? ¿Y la carga diaria de un internado?
- ¿Se entiende cada pantalla sin explicación? ¿Qué palabras confunden?
- ¿Hay datos que se piden dos veces o que faltan?
- ¿Se usa cómodo en el teléfono y en la computadora de la guardia?
- ¿Los textos generados (borrador de ingreso, epicrisis) sirven tal como salen?

---

## 4. Limitaciones conocidas (no hace falta anotarlas)

- **Fenton 2025, INTERGROWTH-21st de 33 a 42 semanas y CRIB II**: esperan los datos oficiales; figuran como pendientes.
- **Definiciones de DBP y tasas de IAAS**: esperan las respuestas del médico.
- **Financiadores y plantillas de indicaciones**: son de ejemplo hasta tener la lista real.
- **Etapa 7 sin hacer**: no hay HTTPS, copias de seguridad automáticas, correo ni acceso desde internet. Todo corre solo en la computadora.
- El PDF necesita que el servicio `gotenberg` esté en marcha (`docker compose ps`).

---

## 5. Pruebas automáticas (para quien desarrolla)

Además de esta guía, el sistema tiene 427 tests y 31 recorridos en el navegador que corren en cada cambio (CI en GitHub). Para correrlos en la PC hace falta el entorno de desarrollo de la [guía de instalación](./guia-instalacion-local.md#2-para-desarrollar):

```bash
pnpm check                     # lint, tipos, tests y formato
E2E_PORT=3000 pnpm e2e         # recorridos en el navegador contra el sistema levantado con Docker
```

Los recorridos agregan pacientes ficticios a la base; para volver al estado inicial, `docker compose down -v`.
