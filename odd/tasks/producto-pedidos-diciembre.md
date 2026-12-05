# Feature: Producto · Pedidos del médico de diciembre

- **Spec:** docs/11-pedidos-medico-diciembre.md
- **Design:** #diseno-tecnico
- **Approval:** approved

Pone al día el producto con lo que la rama `maqueta-pedidos-diciembre` (PR #3) hizo en la maqueta (D1–D4 aprobadas el 04/12/2026). La maqueta es la especificación: `tests/contrast/*` tiene que quedar en verde (al empezar fallaban 36/265: `drafts.test.ts` 30, `stats-tabs.test.ts` 6).

## Diseno tecnico

- Rama de trabajo sobre `maqueta-pedidos-diciembre`; un commit por tarea con `pnpm check` en verde; sin merge a `main` (publica Pages).
- Aislamiento: `admissions.isolationTypes text[]` reemplaza `isolationType`; la migración traduce los tipos viejos (Aéreo → Respiratorio; Contacto y gotas → Contacto + Gotas) y deja vacío lo que no tenía tipo (no se inventa).
- Capacidad: `institution_settings.serviceBeds` (12) y `levelProtocol`; se quita `sectors.capacity`. Sobreocupación avisa, no bloquea (D2).
- Indicaciones: `indication_templates` suma `kind` (base / addon), `levels` y `requires`; las plantillas de ejemplo por patología se reemplazan por los modelos UCI / UTI / Básico + Respiratorio e Ictericia (D4). `_meta.indicationAddons` en la ficha. Motor puro `resolveIndications`.
- Exportación: `buildExportTable` portado al motor (columnas del esquema + derivadas); el servidor solo arma los registros.
- Recepciones: módulo `src/server/receptions` (autorizar → validar → podar → guardar con versión → auditar) y «Internar» que crea la internación con los datos tomados de la recepción.

## Tasks

### TASK-001 — Aislamiento con precauciones combinables
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Contacto, Gotas, Respiratorio y Protector combinables; al menos una al indicar; migración de los tipos viejos sobre datos preexistentes; estadística por tipo igual a la maqueta.
- **Evidence:** `tests/integration/migration-december.test.ts` (4 casos sobre base propia con las migraciones previas: Contacto, Gotas, Aéreo → Respiratorio, Contacto y gotas → las dos, sin tipo o desconocido → activo sin precaución inventada). `tests/integration/care-levels.test.ts`: Protector + Contacto se guarda ordenado y auditado; vacío → «Marcá al menos una precaución»; «Aéreo» rechazado; Dirección rechazada por la Server Action. `tests/contrast/stats-tabs.test.ts` 10/10 (antes 6 rojos). `care-levels.test.ts` con texto «contacto + protector» y migración de tipos. `prisma migrate diff` → vacía. Commit junto con TASK-002 (la cohorte exportada de la maqueta trae los dos cambios; el seed no anda con uno solo). E2E `censo.spec.ts` actualizado, no corrido (sin servidor local en esta sesión).
- **Blocker:** none

### TASK-002 — Cunas del servicio y ocupación
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Una sola capacidad editable (12); mapa por nivel sin tope; aviso de sobreocupación sin bloqueo; ocupación del servicio en Estadísticas.
- **Evidence:** Migración `20261204121000_cunas_del_servicio` probada en `migration-december.test.ts` (12 cunas, sin enlace, `sectors.capacity` eliminada, niveles intactos). `serviceOccupancy` con test (19/12 = 158 %, 7 de más). `saveServiceBeds` valida ≥ 1 y enlace https y audita `config.service_beds_saved`. Inicio: KPI «n cunas libres de 12» o «Sobreocupación…», mapa por nivel con «n internados», «Cunas libres n de 12» aparte, banner ámbar sin bloquear; «Ver protocolo» junto a los selectores de nivel (ingreso rápido y cambio de nivel). Estadísticas → Población con «Ocupación del servicio». `pnpm check`: lint, tipos y formato verdes; tests 424/454, los 30 rojos son `drafts.test.ts` (TASK-003). No verificado en navegador.
- **Blocker:** none

### TASK-003 — Indicaciones por modelo de nivel y complementos
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Modelo base por nivel o elegido; Respiratorio solo con soporte; borrador con encabezado «Modelo X + Complemento»; contraste de borradores verde.
- **Evidence:** `tests/contrast` 265/265 (antes 36 rojos: `drafts.test.ts` 30 y `stats-tabs.test.ts` 6). `src/clinical-engine/drafts.test.ts`: modelo del nivel o elegido, Respiratorio solo con soporte (línea actual ≠ AA o recepción), «Modelo Básico + Ictericia» con las líneas en orden, desfasaje por complementos. `tests/integration/indications.test.ts` (3): borrador con modelo del nivel, Básico + Ictericia guardado sin repetidos y auditado, Respiratorio excluido sin soporte, rechazo de complemento como modelo, modelo como complemento e inactivas. Migración `20261204122000_indicaciones_por_nivel` en `migration-december.test.ts`: ejemplos por patología sin editar se borran, editadas y propias quedan como complemento, Ictericia con texto nuevo, fichas con perfil viejo → complemento o modelo del nivel. `pnpm check` verde: 463/463; `prisma migrate diff` vacía. UI: selector «Modelo / Sumar» en el borrador de ingreso y tipo de plantilla en Configuración; no verificado en navegador.
- **Blocker:** none

### TASK-004 — Exportación con todas las variables
- **State:** DONE
- **Depends on:** TASK-001
- **Owner:** chuli_worker (revisado e integrado por orchestrator)
- **Acceptance:** Base y pseudonimizada con las columnas del esquema más las derivadas, iguales a `buildExportTable` de la maqueta; vacío = sin responder.
- **Evidence:** `src/clinical-engine/export-table.ts` (motor puro). `tests/contrast/export-table.test.ts`: cabeceras, reglas de derivadas y celdas iguales a la maqueta en los 30 pacientes, identificada (219 columnas) y pseudonimizada (211); días por nivel suman la estadía; antibióticos 10 + 7 = 17 y vacío sin cierre; paciente en blanco sin 0 ni «No». Excluidas del contraste con motivo: `fenton_clasificacion` (bloqueo de datos oficiales), `codigo_anon` (HMAC `PSN-…` en vez de `ANON-NNNN`) y `aislamiento_desde` en la pseudonimizada (mm/aaaa: la maqueta deja la fecha exacta, contra PED-05). Pseudonimizada sin `hc`, `rnDni`, `motherName`, `motherDni`, `fatherName`, `birthTime`, `idBand` (igual a la maqueta). `tests/integration/exports.test.ts` 3/3. `tests/contrast` + exports: 275/275. Cambios de contrato: sale `intergrowth` de la base maestra (la maqueta no lo exporta) y el CSV pseudonimizado pasa de 7 a 211 columnas con claves del esquema.
- **Blocker:** none

### TASK-005 — Recepciones e «Internar»
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Libro de nacimientos; alta sin internar; «Internar» crea la internación con los datos tomados de la recepción, sin duplicarlos; auditoría; Dirección no da altas.
- **Evidence:** Migración `20261204123000_recepciones` (solo agrega `receptions` y `reception_counters`; `prisma migrate diff` vacía). Motor puro `src/clinical-engine/receptions.ts` + test (claves existentes en el esquema, indicadores sin suponer lo vacío). `tests/integration/receptions.test.ts` (5): código REC-AAAA-NNNN, validación con el esquema de la ficha, poda de adrenalina sin reanimación auditada, rechazo sin fecha/destino, fecha futura, opción fuera de rango y campo ajeno; «Internar» crea la internación (RN de …, nivel, origen intramuros/sala de partos, `_meta.fromReception`), una sola vez, auditada `admission.from_reception`; la ficha rechaza editar un dato tomado («Apgar 5 min … Recepciones (REC-…)») y acepta lo no tomado; solo se interna destino Neonatología; Server Actions: Dirección rechazada en alta e «Internar», planta sí y redirige a la ficha. `cohort.test.ts`: libro sembrado igual a `generateReceptions` de la maqueta (29 filas, 11 vínculos, mismos indicadores). Navegador (servidor local con base `neosalud_dev` y usuario demo): alta REC-2026-0030 con rama de reanimación y nivel, indicadores actualizados, «Internar» → NEO-2026-000031 con 7 campos leídos «Tomado de Recepciones (REC-2026-0030, 04/12/2026)» y lo demás editable; sin errores de consola ni servidor. `pnpm check` verde: 479/479. Tamaño: ~1.480 líneas de autoría (más 730 del JSON de demo generado); no se divide porque modelo, servicio, pantalla y bloqueo en la ficha se verifican juntos con «Internar». E2E Playwright no corrido.
- **Blocker:** none

### TASK-006 — Recorridos e2e al día con los pedidos
- **State:** DONE
- **Depends on:** TASK-001, TASK-005
- **Owner:** orchestrator
- **Acceptance:** `pnpm e2e` sin las 8 fallas del CI del PR #4 (menú, aislamiento, epicrisis del recorrido 4), sin cambiar el producto.
- **Evidence:** `acceso.spec.ts`: el menú esperado suma «Recepciones» después de «Inicio» en los seis roles clínicos (igual que `renderNav` de la maqueta). `censo.spec.ts`: la casilla «Protector» se busca por rol (`getByRole("checkbox", { name: /^Protector/ })`); con `getByLabel` no aparecía, aunque el nombre accesible es «Protector · Paciente inmunocomprometido sin infección». `recorrido4.spec.ts`: la maqueta se lleva a los mismos valores que la cohorte sembrada (`scripts/export-demo-cohort.ts`): vía del surfactante «TET» → «Por tubo en ventilación mecánica» y tratamiento de la hidrocefalia «Sí» → sin responder (no dice cuál; no se deduce de la DVP del día 72). Local (base `neosalud_e2e` recién sembrada, build de producción): 29/31; las 2 que fallan piden el PDF y dan 503 porque no hay Gotenberg local, y el recorrido 4 ya pasa la comparación de la epicrisis antes de pedir el PDF. `pnpm check` verde: 479/479. El CI, que sí levanta Gotenberg, tiene la última palabra.
- **Blocker:** none
