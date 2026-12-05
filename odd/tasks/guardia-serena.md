# Feature: Dirección visual «Guardia serena» (A + B)

- **Spec:** #especificacion
- **Design:** #diseno-tecnico
- **Approval:** approved

## Especificacion

Pedido del usuario (2026-12-05): llevar a la maqueta y al producto la dirección aprobada «A + B · Guardia serena» (artefacto «NeoSalud · direcciones de diseño», versión 1796474711-de60). Busca un sistema más cómodo, práctico e intuitivo para el médico, con simetría entre componentes y espaciados parejos, y con diseño propio en cada control: el desplegable no puede quedar nativo («vanilla»).

- El Inicio pasa a ser **Mi guardia**:
  - indicadores parejos arriba;
  - a la izquierda, una bandeja de pendientes agrupados en Firmar, Completar y Revisar;
  - a la derecha, un panel de acción para resolver el pendiente elegido sin salir del Inicio.
- La ficha completa queda a un clic, bajo la banda oscura del paciente.

## Diseno tecnico

- **Estilo A.** Paleta verde azulada (acento `#0e6b63` y banda `#0c4c46`), títulos en Lexend y texto en Atkinson Hyperlegible Next. Radios de 12, 16 y 20 px y controles de 44 px de alto.
- **Desplegable propio.** Reemplaza al `<select>` nativo:
  - botón más lista;
  - buscador cuando hay más de 6 opciones;
  - teclado: flechas, Inicio/Fin, Enter y Esc;
  - «Sin responder» siempre visible como opción.
  En la maqueta es una mejora progresiva sobre `select.select`: el `<select>` sigue siendo la fuente de verdad y recibe el evento `change`, así no cambia ningún guardado.
- **Mi guardia.** El panel reutiliza las mismas piezas que la ficha:
  - **Completar:** se cargan solo los datos núcleo que faltan, con el mismo renderizador de campos y el mismo guardado (dato único).
  - **Firmar:** se aplican las mismas validaciones que en la ficha (borrador generado, sin espacios `_____`, al día con los datos y SNOMED en ingreso; ítems obligatorios en epicrisis). Si falta algo, se muestra qué falta y se ofrece abrir la ficha.
  - **Revisar:** lleva a la pestaña del sistema que corresponde.
- **Mapa de cunas.** Sigue en el Inicio, debajo de Mi guardia.
- **Producto.** Aplica los mismos tokens y los mismos componentes. Sus guardados y firmas pasan por `src/server` (autorizar, validar, podar, guardar, auditar).

## Tasks

### TASK-001 — Maqueta: estilo A y desplegable propio
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Todo `select.select` de la maqueta se ve y se maneja con el desplegable propio (mouse, teclado: flechas, Enter, Esc; búsqueda con más de 6 opciones) y al elegir guarda igual que antes (dispara `change` sobre el `<select>`); los deshabilitados no se abren. La banda del paciente es oscura con los 3 pasos. Títulos en Lexend. Sin scroll horizontal en 390 px. Las 3 pruebas de `maqueta/tests` siguen en verde.
- **Evidence:** 2026-12-05 · Navegador (:5180, 1366 px). Ficha de Lucas Pereyra: 31 de 31 `select.select` mejorados. «Cobertura de salud» por teclado (↓, ↓, Enter) guardó «Obra social» en el estado; elegir «Sin responder» lo vacía y el foco vuelve al botón. «Tratamiento de diabetes materna» (7 opciones) muestra buscador; «Sin responder» queda visible al filtrar. Banda oscura con 3 pasos. `node maqueta/tests/verificar-{calculadoras,demo,exportacion}.js` → OK los 3. A 390 px: sin desborde en Inicio, ficha, Internación, Epicrisis, Recepciones, Ingreso, H y E, Estadísticas y Exportar. La tabla Kaiser (antes recortada a la derecha) pasa a tarjetas apiladas. Después, el mismo día, se arreglaron los recortes que ya existían en Configuración (plantillas) e Importar (lista de columnas y selector de archivo): a 390 px, 0 elementos recortados en las 9 pantallas de la maqueta y en Importar y Configuración del producto. Las tarjetas de plantillas se alinean con `subgrid` en escritorio.
- **Blocker:** none

### TASK-002 — Maqueta: Mi guardia (bandeja + panel de acción)
- **State:** DONE
- **Depends on:** TASK-001
- **Owner:** orchestrator
- **Acceptance:** Inicio titulado «Mi guardia» con 4 indicadores parejos (para resolver, ocupación, con soporte respiratorio, datos sin responder). Bandeja agrupada en Firmar, Completar y Revisar. Al elegir un pendiente se abre su panel con la banda del bebé: Completar muestra solo los datos núcleo que faltan y guarda por el mismo camino que la ficha; Firmar firma solo si pasan las mismas validaciones que la ficha (si no, dice qué falta y ofrece abrir la ficha); Revisar lleva a la pestaña del sistema. Al resolver pasa al siguiente pendiente; con la bandeja vacía muestra «Guardia al día». Lo vacío sigue siendo «Sin responder». Sin scroll horizontal en 390 px.
- **Evidence:** 2026-12-05 · Navegador (:5180). Inicio: 7 pendientes (4 firmar, 2 completar, 1 revisar); indicadores 7 · 9 de 12 · 3 con soporte (CNAF 2, VMC 1) · 12 datos. Agustina Medina, Completar: 1 campo («Surfactante en sala de partos») por el desplegable → se guarda, el pendiente desaparece y el panel pasa al siguiente. Thiago Fernández, Firmar: sin botón mientras el borrador está desfasado o con `_____`; tras regenerarlo y completar los espacios en la ficha, «Firmar ingreso» desde el panel → `validated: true`, estado hospitalizado, bitácora «Validación de ingreso», el panel pasa a Agustina. La ficha usa las mismas `signAdmission` y `signEpicrisis` (refactor de los botones de la ficha). A 390 px: 0 desbordes en el Inicio y en los 7 paneles. 3 pruebas de `maqueta/tests` OK. Guía actualizada: `docs/guia-uso-maqueta.md` §3.1.
- **Blocker:** none

### TASK-003 — Producto: estilo A y desplegable propio
- **State:** DONE
- **Depends on:** TASK-001
- **Owner:** orchestrator
- **Acceptance:** Los tokens y las tipografías del producto coinciden con la maqueta. Los `<select>` del producto usan un componente de desplegable propio, accesible (listbox con `aria-activedescendant`) y manejable con teclado. La cabecera del paciente es la banda oscura. `pnpm check` en verde.
- **Evidence:** 2026-12-05 · `src/components/ui/select.tsx` reemplaza los 17 `<select>` de 9 pantallas; el nativo queda oculto con id, name, value y `change`, así los guardados no cambian. `src/app/globals.css` usa los tokens de la maqueta y `src/app/maqueta.css` se regeneró. Navegador (`pnpm start`, :3200, base local con la cohorte ficticia): la ficha NEO-2026-000004 tiene 31 desplegables propios, 0 `<select>` visibles y la banda en `rgb(12, 76, 70)`. «Cobertura de salud» por teclado (↓, Enter) guardó «Obra social»: la ficha lo muestra al recargar y el foco vuelve al botón. `pnpm check` (con `TEST_DATABASE_URL` local): sin violaciones de dependencias, 42 archivos y 479 pruebas en verde, Prettier en verde. Las e2e que buscaban el `<select>` por su rótulo usan `nativeSelect` (`tests/e2e/helpers.ts`); «Firmar» pasa a `exact: true` porque el nombre del desplegable incluye su valor.
- **Blocker:** none

### TASK-004 — Producto: Mi guardia
- **State:** DONE
- **Depends on:** TASK-002, TASK-003
- **Owner:** orchestrator
- **Acceptance:** El Inicio del producto muestra Mi guardia, con el mismo comportamiento que la TASK-002. Completar y firmar pasan por las funciones existentes de `src/server` (autorizar, validar, podar, guardar con versión, auditar). `pnpm check` en verde. Hay un recorrido e2e de Mi guardia.
- **Evidence:** 2026-12-05 · Piezas: `unitOverview` devuelve `guard`, `onSupport` y `missingAdmissionTotal`; `src/app/(app)/inicio/page.tsx` arma Mi guardia; `src/components/clinical/guard.tsx` completa con `useRecordState`/`saveSectionAction` y firma con `SignDialog`/`validateDocumentAction`, los mismos que la ficha. El checklist de firma sale de `signBlockers`. Navegador (:3200): mismos números que la maqueta (7 pendientes, 9 de 12, 3 con soporte CNAF 2 y VMC 1, 12 datos). Completar de Lucas muestra los 11 datos; «Obra social» abre su rama y aparece el financiador. Firmar de Thiago muestra «borrador desfasado» y ofrece abrir la ficha. A 390 px, 0 desbordes en el Inicio y en los paneles fill, adm y resp; los indicadores quedan 2×2 y la bandeja entra en la primera pantalla. `tests/e2e/guardia.spec.ts` cubre 3 casos: Saltar; completar «Chagas» con el desplegable, confirmar el valor en la ficha y luego firmar el ingreso desde el panel con 2FA (antes, sin borrador, no ofrece firmar); y que la Dirección no carga ni firma. `censo.spec` se adaptó a los indicadores nuevos. `pnpm e2e` sobre una base nueva con la cohorte ficticia y Gotenberg en :3011: 34/34. `pnpm check` en verde (479 pruebas). Maqueta: los 3 `maqueta/tests` OK. Docs: `docs/02` §2.1 y `docs/guia-instalacion-local.md`.
- **Blocker:** none

### TASK-005 — Producto igual a la maqueta (repaso pantalla por pantalla)
- **State:** DONE
- **Depends on:** TASK-002, TASK-004
- **Owner:** orchestrator
- **Acceptance:** Con la misma cohorte ficticia, el Inicio del producto muestra los mismos pendientes, en el mismo orden y con los mismos textos que la maqueta: banda «EG, peso, día, sector», controles de firma con nombre (✓ o !) y textos del panel Completar. El sector CE se llama «Cuidados básicos» en los dos. Configuración muestra las plantillas como tarjetas alineadas, igual que la maqueta. Las diferencias de alcance que no son visuales quedan anotadas. `pnpm check`, las 3 pruebas de la maqueta y las e2e en verde.
- **Evidence:** 2026-12-05 · `signChecks` (`src/server/clinical/documents.ts`) da los controles con nombre en el orden de la maqueta. `signBlockers` sale de `signChecks`, así la ficha y Mi guardia no pueden diferir. La prueba de integración «controles de la firma con nombre» cubre tres casos: sin borrador, generado con espacios y completo. `unitOverview` ordena por código, como `state.patients`. Migración `20261205150000_cuidados_basicos`. Navegador (maqueta :5180 frente a producto :3200): Inicio con los mismos 7 pendientes en el mismo orden, la banda «EG 35+6, 2.410 g, día 13, UTI 2» y el mismo patrón de controles. `pnpm check`: 42 archivos, 480 pruebas en verde. `maqueta/tests` OK los 3. Configuración: a 1366 px las tarjetas de plantillas alinean los textos por fila (y 705/705/705, 1000/1000); a 390 px no hay ningún elemento recortado. e2e en `neosalud_e2e7` con Gotenberg en :3011: 33/34. Falló una vez «tablas seriadas» de `internacion.spec`, que este repaso no toca; corrida sola, pasó 3 de 3. Ojo: Playwright reutiliza cualquier servidor que ya escuche en :3200, así que antes de correr las e2e hay que liberar ese puerto. Diferencias de alcance que quedan, sin efecto visual:
  - Importar: la maqueta usa CSV, el producto .xlsx.
  - «Mi perfil»: en el producto vive en /cuenta.
  - Exportar: el producto ofrece más descargas.
  - Día de vida: la maqueta usa la fecha congelada `REF_DATE`.
- **Blocker:** none
