# Feature: Producto · Etapa 3 (ficha de ingreso)

- **Spec:** #especificacion
- **Design:** #diseno-tecnico
- **Approval:** approved (el usuario pidió seguir con la etapa 3, 02/12/2026)

## Especificacion

La ficha de ingreso completa, igual a la maqueta (`maqueta/app.js`: `viewIngreso`, `fieldControlHtml`, `schemaSectionHtml`, `growthTableHtml`, `partoReadoutHtml`, `calculatorsHtml`, diagnósticos, borrador, firma y enmienda):

- Las 6 secciones con todos sus campos, ramas que se abren con la respuesta y se descartan al cerrarse (auditado), bloques de patologías obstétricas, buscador de variables y contador de completos por sección.
- Datos leídos de otro apartado («tomado de …»), tamaño al nacer, calculadoras (Kaiser, Neocosur, CRIB II) con lo que falta.
- Diagnósticos con SNOMED CT obligatorio y CIE-10 opcional.
- Borrador generado, editable, con perfil de indicaciones, aviso de desfasaje y regeneración que conserva lo completado.
- Firma con contraseña y código 2FA (ADR-005, docs/10 §5), enmienda con motivo que conserva la versión firmada, y PDF institucional.
- Configuración del servicio que usan las calculadoras y el borrador.

## Diseno tecnico

- Formulario genérico que lee el esquema (`src/clinical-schema`) y usa el motor en el navegador para mostrar ramas y calculadoras al instante; guardado automático por sección con versión (conflicto si otra persona guardó antes) y poda en el servidor (autoridad).
- Diagnósticos, perfil de indicaciones y resultados oficiales registrados (Kaiser, Neocosur) en la sección `_meta`.
- Documentos en `clinical_documents` (firmados inmutables por trigger). Firma: hash SHA-256 del texto, usuario, matrícula y fecha.
- PDF: HTML del documento convertido por Gotenberg (contenedor interno, sin servicios externos).

## Tasks

### TASK-001 — Formulario de la ficha por esquema
- **State:** IN_PROGRESS
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Las 6 secciones con los controles de la maqueta (Sí/No + otra respuesta, casillas con «Sin patología» excluyente, financiador con lista, selects con «Sin responder», números, fechas, textos); ramas anidadas marcadas con ↳ y bloques de casillas; «A confirmar»; contador por sección; secciones plegables; buscador de variables sin tildes. Guardado automático por sección con versión; conflicto avisado; lo descartado por cerrar una rama se informa y queda auditado. Solo lectura sin permiso de carga.
- **Evidence:**
- **Blocker:** none

### TASK-002 — Calculadoras y datos leídos
- **State:** TODO
- **Depends on:** TASK-001
- **Owner:** orchestrator
- **Acceptance:** Tabla de tamaño al nacer (INTERGROWTH-21st y «pendiente de datos oficiales» para Fenton y ≥ 33 semanas); trastornos hipertensivos; corioamnionitis y EGB «tomados de»; Kaiser con tabla por examen, datos usados, resumen para la calculadora oficial y resultado oficial registrado; Neocosur con datos por predictor, enlace oficial y score registrado; CRIB II con lo que falta o «pendiente de datos oficiales». Todo se recalcula al instante en el navegador.
- **Evidence:**
- **Blocker:** none

### TASK-003 — Diagnósticos de ingreso
- **State:** TODO
- **Depends on:** TASK-001
- **Owner:** orchestrator
- **Acceptance:** Buscador por CIE-10, SNOMED CT o texto; principal y secundarios; SNOMED CT a mano cuando el catálogo no tiene equivalente; conceptos solo SNOMED CT; aviso si falta SNOMED CT; auditado.
- **Evidence:**
- **Blocker:** none

### TASK-004 — Configuración del servicio
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Nombre de la institución, versión e incidencia local del Kaiser, financiadores y plantillas de indicaciones (crear, editar, desactivar, ordenar) editables por quien tenga «Modificar la configuración»; el resto solo lectura; auditado. Seed con los valores de ejemplo de la maqueta.
- **Evidence:** 2026-12-02 · Tablas `financiers` e `indication_templates`; `src/server/config/settings.ts` y `/configuracion` con los paneles de la maqueta: datos institucionales (nombre, versión del Kaiser, incidencia local limitada a los valores de la calculadora oficial, cierre de sesión e indicación de que el logo llega en la etapa 7), capacidad de sectores con ocupación actual, financiadores por tipo (los que salen de la lista quedan inactivos, no se borran) y plantillas (alta, edición, activa). Solo lectura sin «Modificar la configuración»; todo auditado. Seed con los 17 financiadores y 5 plantillas de ejemplo de la maqueta, marcados como ejemplo. 3 tests de integración.
- **Blocker:** none

### TASK-005 — Borrador de ingreso
- **State:** TODO
- **Depends on:** TASK-001, TASK-003, TASK-004
- **Owner:** orchestrator
- **Acceptance:** Generar con el motor (mismo texto que la maqueta), perfil de indicaciones, texto editable con guardado automático, aviso de desfasaje con valor anterior y nuevo, regenerar conservando lo completado, aviso de «_____» pendientes.
- **Evidence:**
- **Blocker:** none

### TASK-006 — Firma y enmienda
- **State:** TODO
- **Depends on:** TASK-005
- **Owner:** orchestrator
- **Acceptance:** Validar exige permiso de firma, contraseña y código 2FA, borrador sin «_____», sin desfasaje y con SNOMED CT en todos los diagnósticos; guarda hash, firmante y fecha; pasa el ingreso a «Hospitalizado»; el firmado no se modifica (trigger). Enmienda con motivo: conserva la versión firmada y abre un borrador nuevo; versiones anteriores visibles. Todo auditado.
- **Evidence:**
- **Blocker:** none

### TASK-007 — PDF institucional
- **State:** TODO
- **Depends on:** TASK-006
- **Owner:** orchestrator
- **Acceptance:** PDF con membrete del servicio, datos del paciente, texto del documento y bloque de firma (firmante, matrícula, fecha, hash) o leyenda «BORRADOR — sin validez»; generado por Gotenberg en la red interna; descarga auditada.
- **Evidence:**
- **Blocker:** none

### TASK-008 — Recorrido 2 y contraste
- **State:** TODO
- **Depends on:** TASK-002, TASK-006, TASK-007
- **Owner:** orchestrator
- **Acceptance:** Playwright, recorrido 2 de docs/02: ingreso rápido → ramas (reanimación, diabetes, RPO) → Kaiser → diagnóstico → borrador → cambio de un dato → desfasaje → regenerar → completar examen → firmar con 2FA → PDF; descarte de rama auditado; corre también contra `docker compose up`.
- **Evidence:**
- **Blocker:** none
