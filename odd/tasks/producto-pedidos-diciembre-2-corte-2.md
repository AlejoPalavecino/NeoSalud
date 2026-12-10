# Feature: Producto · Pedidos del médico, segunda tanda (corte 2)

- **Spec:** docs/12-pedidos-medico-diciembre-2.md
- **Design:** #diseno-tecnico
- **Approval:** approved

Pedido del 10/12/2026: «Arrancá con el producto del corte 2». Pone el producto al día con la maqueta del corte 2 (PR #9): diagnósticos por sistema (MEC-A, PED-12, D10) y punto 11 de la epicrisis con exportación (PED-17).

## Diseno tecnico

- La rama del corte 2 de la maqueta (`claude/maqueta-pedidos-diciembre-2-corte-2`) se actualizó con su base, que ya tiene el producto del corte 1 (PR #10). Este corte sale de ahí: `claude/producto-pedidos-diciembre-2-corte-2`, y el PR va contra la rama del corte 2. Sin merge a `main`.
- **Guardado:** una cronología por sistema (`dxResp`, `dxCardio`, `dxInfec`, `dxNeuro`) en `clinical_events`, con fecha, diagnóstico y observaciones. Reusa guardado con versión, poda, auditoría y panel. Sin migración (el tipo de evento es texto libre).
- **Derivado, no guardado:** el sistema sale de la cronología; CIE-10, SNOMED CT y la descripción canónica salen del catálogo en `normalizeRecord` (`catalogMatch`). Lo que no coincide es texto libre, sin código. El servidor descarta cualquier campo extra.
- La maqueta guarda los cuatro en una lista (`hosp.sysDiagnoses`) con `system`; el contraste los separa (`tests/contrast/lists.ts`).
- Epicrisis: el punto 11 suma «Diagnósticos durante la internación, por sistema», sin repetir los códigos de arriba. El snapshot suma `sysDiagnoses`: un borrador viejo sin la clave no queda desfasado (ausente = vacío).
- Exportación: `diagnosticos_por_sistema`, sin observaciones (texto libre que podría identificar).

## Tasks

### TASK-001 — Diagnósticos por sistema: datos, epicrisis y exportación
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Contraste en verde, incluidos los 4 rojos del corte 2 (epicrisis y exportación). Un diagnóstico guarda solo fecha, texto y observaciones; el sistema y los códigos se derivan; texto libre sin código; sin diagnóstico no se guarda. Punto 11 sin repetidos y sin observaciones; borradores viejos no quedan desfasados.
- **Evidence:** Local, 10/12/2026: contraste con el corte 2 antes de los cambios, 4 rojos de 272 (`drafts` 2, `export-table` 2); después, `npx vitest run --exclude "tests/integration/**"` → 421/421 (incluye 10 nuevos en `src/clinical-engine/system-diagnoses.test.ts`). `pnpm typecheck`, eslint, depcruise, prettier y `pnpm build` en verde. Cohorte demo regenerada con los 4 diagnósticos de la maqueta. CI del PR #11 (run 48563577777, 10/12/2026): vitest con Postgres 499/499 (43 archivos), incluida «cronologías y tablas seriadas» 4/4 con el caso nuevo; migraciones y seed OK.
- **Blocker:** none

### TASK-002 — Diagnósticos por sistema en las cuatro pestañas
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Panel «Diagnósticos · <sistema>» al final de Respiratorio, Cardiovascular, Infeccioso y Neurológico. Campo con el catálogo como lista y aviso en vivo (catálogo o texto libre). Las sugerencias abren el formulario precargado, no guardan solas y desaparecen cuando ya están cargadas. Título «Agregar diagnóstico · <sistema>».
- **Evidence:** Tipos y build en verde. Sin navegador sobre el producto (necesita Postgres, sin Docker local). CI del PR #11 (run 48563577777): Playwright 35/35 (antes 34), incluido el e2e nuevo de `tests/e2e/internacion.spec.ts` (sugerencia precargada que no guarda al cancelar, código del catálogo, texto libre sin código).
- **Blocker:** none
