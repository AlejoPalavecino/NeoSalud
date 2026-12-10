# Feature: Producto · Pedidos del médico, segunda tanda (corte 5 provisorio, hoja de indicaciones)

- **Spec:** docs/12-pedidos-medico-diciembre-2.md
- **Design:** #diseno-tecnico
- **Approval:** approved

Pedido del 10/12/2026: «Vamos con el corte 5» y, sin los Excel del servicio (M1), «Hoja provisoria». La decisión es D23 en docs/12. Pone el producto al día con la maqueta del corte 5 (PR #16). M1 sigue abierto: la hoja definitiva se hace con el modelo del servicio.

## Diseno tecnico

- Rama `claude/producto-pedidos-diciembre-2-corte-5`, sacada de `claude/maqueta-pedidos-diciembre-2-corte-5` (8507dc3). El PR va contra esa rama. Sin merge a `main`.
- **Motor (puro):** `indicationsSection` e `indicationsSheet(rec, doc)` en `src/clinical-engine/drafts.ts`, port exacto de la maqueta.
  - El documento llega como argumento (`IndicationsSource`), porque `ClinicalRecord` solo trae el ingreso firmado.
  - Los generadores existentes no cambian.
- **Servidor:** `indicationsDownload` en `downloads.ts` toma el documento de ingreso vigente (el último no enmendado, firmado o borrador). Sin documento o sin la sección 6, `NoIndicationsError` (la ruta responde 409).
  - PDF y Word usan el estado `indications`, con su propia aclaración en lugar del bloque de firma: no imprime la huella ni la nota del resumen.
- **Ruta:** `/api/pacientes/[code]/indicaciones?formato=pdf|docx|html`, con el manejador común de `download-routes.ts` (sesión, permiso `viewClinical`) y la auditoría `document.indications` (documento, estado y formato). No guarda nada más. Enfermería tiene `viewClinical`.
- **Pantalla:** en el panel del ingreso, «Hoja de indicaciones (PDF)» y «(Word)». Sin la sección 6, el botón queda deshabilitado y dice por qué.

## Tasks

### TASK-001 — Hoja de indicaciones provisoria en el producto
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Para los pacientes ficticios y el ingreso de un internado:
  - la hoja es igual a la de la maqueta en los 30 pacientes (ingreso firmado, borrador y sin la sección 6);
  - copia la sección 6 del documento vigente con su origen; un borrador lleva «borrador» en el archivo;
  - sin documento o sin esa sección no se arma;
  - no modifica documentos y cada descarga queda en la auditoría.
- **Evidence:** Local, 10/12/2026:
  - `npx vitest run --exclude "tests/integration/**"` → 507/507 (29 archivos). Incluye 30 casos nuevos de contraste de la hoja (tres variantes por paciente) y 1 de `pdf.test.ts`.
  - tsc, eslint, depcruise, prettier y `pnpm build` en verde; las `verificar-*.js` de la maqueta, en verde.
  - La pantalla del producto no se abrió localmente (sin Postgres). `tests/integration/downloads.test.ts` (caso nuevo de la hoja) y `tests/e2e/documentos.spec.ts` (descarga de la hoja del borrador y su asiento en la auditoría) corren en la CI del PR.
  - CI del PR #17, commit b09981e (run 48635405688, 10/12/2026): en verde. Vitest con Postgres 597/597, incluido `tests/integration/downloads.test.ts` (4 casos, uno de la hoja). Playwright 36/36, con la descarga de la hoja en `tests/e2e/documentos.spec.ts`.
- **Blocker:** none
