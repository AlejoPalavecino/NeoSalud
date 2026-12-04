# Prompt · Maqueta: pedidos del médico de diciembre

Copiar desde la línea siguiente y enviarlo al agente.

---

Vas a implementar en la **maqueta** de NeoSalud (`maqueta/`, HTML/CSS/JS sin dependencias) los pedidos que mandó el jefe de Neonatología. El objetivo es que el médico **los vea funcionando de forma simulada** antes de tocar el producto. **No toques `src/`, `prisma/` ni `tests/` del producto**: eso es una tarea posterior.

## Qué leer antes de empezar

1. `CLAUDE.md` (reglas clínicas innegociables y convenciones).
2. **`docs/11-pedidos-medico-diciembre.md`**: es la especificación. Tiene la transcripción, los pedidos `PED-01` a `PED-07` con criterios de aceptación, los choques con ADR-001 y las decisiones pendientes `D1`–`D7`.
3. `docs/guia-uso-maqueta.md` (qué muestra hoy cada pantalla) y `odd/tasks/producto-niveles-cuidado.md` (el último cambio de niveles y aislamiento, que este trabajo continúa).
4. `odd/tasks/maqueta-validacion.md` (cómo se trabaja la maqueta: rama, commits, prueba en navegador).

## Decisiones ya tomadas (no las vuelvas a preguntar)

El usuario aprobó el 04/12/2026 las decisiones de la tabla §4 de `docs/11`:
- D1: cuatro niveles (UCI, UTI 1, UTI 2, Cuidados especiales), con «Cuidados especiales (básico)» donde haga falta aclararlo.
- D2: más de 12 internados → aviso ámbar, no bloqueo.
- D3: tipos de aislamiento combinables (Contacto, Gotas, Respiratorio, Protector).
- D4: las plantillas por patología se reemplazan por modelos UCI / UTI / Básico + complementos Respiratorio e Ictericia.
- D5–D7: lo que falta del médico (planilla de referencia, planilla de recepción, textos de los modelos) se reemplaza por **contenido de ejemplo ficticio marcado «A confirmar»**. No inventes que es el texto real del servicio.

## Dónde está cada cosa

| Pedido | Archivos y puntos de entrada |
| :--- | :--- |
| PED-01 nivel elegido por el médico | `app.js`: selector de nivel en el ingreso rápido y el diálogo «Cambiar nivel de cuidados»; textos de guía en `viewConfiguracion` (~l. 2807) y el guion (~l. 2920). |
| PED-02 12 cunas intercambiables | `data.js` `SECTORS` (l. 122, `capacity` por nivel) y `CAPACITY_TO_CONFIRM`; `app.js` `viewInicio` (`totalBeds` l. 1541, mapa por nivel l. 1633), Configuración (l. 2818) y Estadísticas (l. 2314). |
| PED-03 aislamiento | `data.js` `ISOLATION_TYPES` (l. 130) y `ensureCareFields`; diálogo de aislamiento en `app.js` (~l. 3947); estadística por tipo (~l. 2327). El modelo pasa de `isolation.type` (texto) a `isolation.types` (lista): migrá los datos guardados en `prepareState`. |
| PED-04 indicaciones | `app.js` `indicationProfileHtml` (l. 736), handlers del perfil (~l. 3306–3334), editor de plantillas en Configuración (~l. 2857, 3881); `engine.js` `generateAdmissionDraft` (l. 874) y el snapshot del perfil (l. 664, 698); `data.js` `INDICATION_TEMPLATES` (l. 215). «Tiene soporte respiratorio» se calcula en el motor (puro) a partir de la recepción y de `hosp.respEvents`. |
| PED-05 exportación completa | `app.js` handlers `btn-exp-master` y `btn-exp-anon` (~l. 3649–3677), vista previa hoja «base» (~l. 2593) y diccionario (`btn-exp-dict`). Las derivadas van al **motor** (`engine.js`), junto a `deriveRespiratory`, `deriveCatheters`, `deriveRopWorst`; agregá `deriveLevelDays` (desde `p.levelHistory`) y `deriveAntibioticDays` (suma de `days` de `hosp.iaasEpisodes`). Las columnas primarias se generan **recorriendo el esquema** (`schema.js`), no a mano. |
| PED-06 Recepciones | Sección nueva en la navegación (`renderNav`, ~l. 306) y una `viewRecepciones`. Reusá los campos de «Recepción y reanimación» de `schema.js` (l. 190) en vez de duplicarlos, y el patrón de «Importar → Documento» para la simulación de la foto. La planilla de ejemplo es una imagen o SVG **ficticio** dentro de `maqueta/`. |
| PED-07 demo completa | `cohort.js` (`PROFILES`, `generate`, `SEED_PATCH`) y los casos guía de `data.js`. Mantené el generador con semilla fija. |

## Cómo hacerlo

1. **Rama y tablero.** Desde `main`, creá la rama `maqueta-pedidos-diciembre`. Creá el tablero `odd/tasks/maqueta-pedidos-diciembre.md` con la plantilla TTP (`Spec` → `docs/11-pedidos-medico-diciembre.md`, `Approval: approved`) y **una tarea por pedido**, en este orden de dependencias:
   - TASK-001 PED-03 aislamiento (chico, sin dependencias)
   - TASK-002 PED-01 + PED-02 nivel y cunas
   - TASK-003 PED-04 indicaciones
   - TASK-004 PED-05 exportación completa
   - TASK-005 PED-06 Recepciones
   - TASK-006 PED-07 demo completa y guía (va al final porque usa todo lo anterior)
   - TASK-007 Confirmar con el médico (BLOCKED, owner usuario: D5–D7)
2. **Por cada tarea:** implementá el cambio mínimo que cumple la aceptación de `docs/11`, probalo en el navegador y anotá la evidencia en el tablero antes de pasar a la siguiente.
3. **Motor puro:** todo cálculo nuevo (días por nivel, días de antibióticos, soporte respiratorio, columnas derivadas) va en `engine.js`, sin tocar el DOM. Si agregás un cálculo, sumale un caso a `maqueta/tests/` o un script de verificación con node, como `verificar-calculadoras.js`.
4. **Estado guardado:** si cambiás la forma de los datos, subí `DATA.STATE_VERSION` **o** migrá en `prepareState`. Un navegador con datos viejos tiene que abrir sin errores. Subí el `?v=` de los scripts en `index.html` para romper la caché.
5. **Guía:** actualizá `docs/guia-uso-maqueta.md` (secciones 3.1, 3.2, 3.3, 3.7, la nueva de Recepciones y el guion de 15 minutos) y el «Guion de recorridos» de `app.js` con los casos de PED-07. Sacá las preguntas que el médico ya respondió (cunas por nivel, criterios de escalada, tipos de aislamiento).

## Reglas que no se negocian

- **Nunca inventar datos clínicos:** lo no registrado es «Sin responder». En la exportación una celda vacía es vacía, no 0 ni «No». Los datos de la demo son ficticios y completos a propósito; los huecos solo en los casos que los muestran.
- **Sin IA** (ADR-001): el nivel lo elige una persona. Nada sugiere ni cambia el nivel solo. La foto de Recepciones es una simulación, sin OCR.
- **Dato único:** lo cargado en Recepciones aparece leído en la ficha de ingreso («tomado de Recepciones»), no se carga dos veces.
- **Cero datos huérfanos y auditoría:** cambiar de nivel, de aislamiento o de modelo de indicaciones queda en la bitácora; al cerrar una rama se descartan sus subcampos.
- Textos de pantalla en castellano de Argentina, fechas dd/mm/aaaa, EG `24+2`, pesos `1.120 g`. Código en inglés.
- Sin datos reales de pacientes en ningún lado.

## Cómo verificar

- Levantá la maqueta con la configuración `maqueta` de `.claude/launch.json` (`python -m http.server 5180 --directory maqueta`) y recorré cada criterio de aceptación de `docs/11` en el navegador: interacción real (clics, formularios, descargas), consola sin errores y una captura por pedido.
- Probá **Reiniciar maqueta** y también abrir con un estado viejo guardado en `localStorage`.
- Descargá la base maestra y el CSV pseudonimizado y comprobá las columnas (que no haya columnas vacías en toda la demo y que los días por nivel de un egresado sumen su estadía).
- Corré `node maqueta/tests/verificar-calculadoras.js` y tus verificaciones nuevas.
- Accesibilidad básica de lo nuevo: navegable con teclado, etiquetas en los campos, botones deshabilitados con el motivo visible.

## Entrega y límites

- **Un commit por tarea**, en castellano, con la evidencia anotada en el tablero.
- Al terminar, abrí un PR de `maqueta-pedidos-diciembre` contra `main`. **No hagas merge**: `main` publica la maqueta en GitHub Pages y el merge lo aprueba el usuario.
- Si un pedido no se puede cumplir sin una decisión que no está en `docs/11` (alcance, datos o UX), pará esa tarea, marcala BLOCKED con la pregunta concreta y seguí con las que no dependen de ella.
- Al cerrar, informá: qué cambió por pedido, cómo lo verificaste (comandos, capturas), qué quedó «A confirmar» y qué habría que replicar después en el producto (`src/`).
