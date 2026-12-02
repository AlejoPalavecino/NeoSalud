# Feature: Producto · Etapa 2 (padrón y censo)

- **Spec:** #especificacion
- **Design:** #diseno-tecnico
- **Approval:** approved (el usuario pidió seguir con la etapa 2, 02/12/2026)

## Especificacion

Primeras pantallas clínicas reales, iguales a la maqueta (`maqueta/app.js`: `viewInicio`, `viewIngresos`, `renderPatientStrip`, `viewAdmin`):

- **Inicio**: saludo, 6 indicadores, «Para resolver», actividad reciente y mapa de cunas por sector con buscador.
- **Ingreso**: ingreso rápido (solo el nombre es obligatorio; lo demás queda «Sin responder») con ID correlativo `NEO-AAAA-NNNNNN`, y lista de fichas por completar o firmar y firmadas.
- **Paciente**: encabezado con nombre, estado, EG, peso, día de vida, sector, ID y HC; los tres pasos (Ingreso, Internación, Egreso); pase de sector con historial.
- **Administración**: usuarios, roles y permisos editables por la jefatura, y bitácora de auditoría.
- La base local trae los 30 pacientes ficticios de la maqueta, para probar con datos.

## Diseno tecnico

Tablas nuevas (ADR-004): `sectors`, `patients`, `admissions` (con columnas promovidas y contador por año), `sector_stays`, `record_sections` (JSONB por sección del esquema), `clinical_events` (cronologías) y `clinical_documents` (borradores y firmados). El servidor arma el `ClinicalRecord` del motor desde esas tablas: Inicio, Ingreso y las etapas siguientes usan el mismo motor que ya está contrastado con la maqueta.

## Tasks

### TASK-001 — Modelo de datos de la internación
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Migración con las tablas de arriba; correlativo `NEO-AAAA-NNNNNN` sin saltos ni duplicados con altas concurrentes (test con 20 altas en paralelo); `loadClinicalRecord` devuelve el registro del motor; guardado de sección con control de versión (conflicto si otra persona guardó antes) y poda de ramas auditada.
- **Evidence:** 2026-12-02 · Migración `internacion`: `sectors`, `patients`, `admission_counters`, `admissions` (columnas promovidas), `sector_stays`, `record_sections`, `clinical_events`, `clinical_documents` (trigger: un firmado no se modifica ni se borra; solo puede pasar a «enmendado»), `institution_settings` (una fila) y `role_permissions`. `src/server/clinical/record.ts` arma el `ClinicalRecord` del motor desde las tablas; `census.ts`: correlativo con UPSERT atómico, ingreso rápido, guardado de sección con versión y poda de ramas sobre toda la ficha (incluye otras secciones), pase de sector. 7 tests de integración: 20 altas simultáneas → NEO-2026-000001 a 000020 sin saltos ni duplicados; ingreso rápido con solo el nombre; conflicto de versión; cerrar reanimación descarta 3 subcampos y queda en auditoría; Chagas que deja de ser reactiva poda el seguimiento de hospitalización; rangos inválidos rechazados; pase de sector con historial. Ajuste en la poda: el contexto que el motor no puede definir (falta EG o peso) cuenta como «aplica», para no borrar datos por falta de otro dato.
- **Blocker:** none

### TASK-002 — Cohorte ficticia en la base local
- **State:** DONE
- **Depends on:** TASK-001
- **Owner:** orchestrator
- **Acceptance:** El seed de dev carga los 4 sectores y los 30 pacientes de la maqueta (secciones, cronologías y borradores), mapeando los 13 valores heredados; el motor calcula sobre la base lo mismo que la maqueta (estadísticas idénticas); bloqueado en prod.
- **Evidence:** 2026-12-02 · `scripts/export-demo-cohort.ts` exporta la cohorte de la maqueta a `prisma/demo-cohort.json` (30 internaciones, 177 registros de cronologías), validando cada sección y registro con el esquema: 27 correcciones de valores heredados con equivalente inequívoco (eventos nutricionales viejos, motivos de transfusión libres → «Otro» con el texto original, oximetría «Negativa» → «Normal», reflejo rojo «Presente» → «Normal», «Quirúrgico» → «Ligadura quirúrgica»), 0 datos descartados. `prisma/seed-cohort.ts` (desde el seed de dev, bloqueado en prod): 4 sectores, incidencia local 0,5 (A confirmar), internaciones con secciones, cronologías, pases y documentos; firmados de la maqueta sin texto se generan con el motor y sus marcadores llevan «[completado en la demostración]»; el correlativo sigue en 30. Tests de integración: idempotente; estadísticas leídas desde la base iguales a la maqueta en 4 filtros; firmados sin marcadores e inmodificables (trigger).
- **Blocker:** none

### TASK-003 — Ingreso rápido y fichas de ingreso
- **State:** DONE
- **Depends on:** TASK-001
- **Owner:** orchestrator
- **Acceptance:** Pantalla «Ingreso» como la maqueta: formulario rápido (nombre obligatorio, el resto opcional), «Crear y seguir ingresando» / «Crear y completar la ficha», lista de fichas con buscador y datos del ingreso sin responder; solo roles con permiso de ingresar; alta auditada.
- **Evidence:** 2026-12-02 · `/ingresos`: formulario rápido igual a la maqueta (nombre obligatorio; «Crear y seguir ingresando» vacía el formulario y avisa el código; «Crear y completar la ficha» abre el paciente), lista de fichas por completar o firmar y firmadas con buscador sin tildes y cantidad de datos del ingreso sin responder. Solo con permiso «Ingresar pacientes». Verificado en navegador.
- **Blocker:** none

### TASK-004 — Inicio: tablero y mapa de cunas
- **State:** DONE
- **Depends on:** TASK-002
- **Owner:** orchestrator
- **Acceptance:** Indicadores, «Para resolver», actividad reciente y mapa de cunas como la maqueta, calculados con el motor; cuna libre abre el ingreso rápido en ese sector; buscador por nombre, HC o DNI materno.
- **Evidence:** 2026-12-02 · `/inicio` con la cohorte: 6 indicadores (19 internados, 3 ingresos sin firmar, 19 con datos por completar…), «Para resolver», actividad reciente de la bitácora y mapa de cunas por sector con buscador; cuna libre abre el ingreso rápido con el sector elegido; cada cuna abre el paso que necesita atención. Lógica portada de la maqueta a `src/clinical-engine/unit.ts`. Hoja de estilos de la maqueta incorporada tal cual (`src/app/maqueta.css`) para que el aspecto coincida. 0 errores de consola.
- **Blocker:** none

### TASK-005 — Encabezado del paciente y pase de sector
- **State:** DONE
- **Depends on:** TASK-002
- **Owner:** orchestrator
- **Acceptance:** Encabezado persistente y pasos de la internación; pase de sector con motivo, historial y auditoría; solo con permiso de cargar datos clínicos.
- **Evidence:** 2026-12-02 · `/pacientes/[código]/{ingreso,internacion,egreso}`: encabezado como la maqueta (estado, EG, peso, día de vida, sector, ID, HC) y los tres pasos con su estado (firmado, con cambios posteriores, días de internación, cronología abierta, epicrisis); el menú resalta «Ingreso» u «Hospitalización» según el paso. Pase de sector con motivo e historial (con permiso de cargar datos clínicos). Contenido de cada paso: «En construcción · Etapa 3/4/5».
- **Blocker:** none

### TASK-006 — Administración: usuarios, roles y auditoría
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Alta de usuario con contraseña temporal (obliga a cambiarla y a configurar 2FA), edición, desactivación, reinicio de contraseña y de 2FA; permisos por rol editables por la jefatura (la jefatura no puede quitarse la administración); bitácora filtrable por usuario, acción y fecha; todo auditado.
- **Evidence:** 2026-12-02 · `/administracion` con pestañas Usuarios, Roles y permisos, Auditoría. Alta con contraseña temporal mostrada una sola vez (obliga a cambiarla y a configurar 2FA), edición, desactivación (cierra sesiones), nueva contraseña, reinicio de 2FA; permisos por rol editables con permisos fijos (jefatura no se quita la administración; administración TI nunca ve datos clínicos) y que se aplican a menús y acciones; bitácora filtrable por usuario, tipo, registro y fechas, paginada. 5 tests de integración y 2 unitarios.
- **Blocker:** none

### TASK-007 — Recorridos y contraste de la etapa
- **State:** DONE
- **Depends on:** TASK-003, TASK-004, TASK-005, TASK-006
- **Owner:** orchestrator
- **Acceptance:** Playwright: recorrido 1 de docs/02 (censo y permisos por rol), ingreso rápido, pase de sector, alta de usuario; indicadores del Inicio iguales a los de la maqueta con la cohorte ficticia; corre también contra `docker compose up`.
- **Evidence:** 2026-12-02 · `tests/e2e/censo.spec.ts` (6 recorridos): indicadores del Inicio contrastados con la maqueta cargándola en el test (internados, ingresos sin firmar, altas pendientes, «N de capacidad» por sector); buscador; ingreso rápido con solo el nombre → aparece en fichas como «Ingreso incompleto» → abre el paciente con «EG sin responder»; pase de sector con motivo e historial; Dirección sin ingreso rápido ni pase; alta de usuario con contraseña temporal y registro en la bitácora. Total 20 recorridos en verde contra `pnpm start` y contra `docker compose up` en un proyecto limpio (migraciones + 8 usuarios + 30 internaciones automáticas). Corregido en la prueba: el cajón del teléfono no abría porque un cambio no se había aplicado al componente; y el CSS propio duplicaba reglas de la maqueta. Nota para pruebas locales: `pnpm e2e` reutiliza un servidor que ya esté corriendo en el puerto 3200; detenerlo antes de probar una compilación nueva.
- **Blocker:** none
