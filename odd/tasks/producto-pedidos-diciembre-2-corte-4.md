# Feature: Producto · Pedidos del médico, segunda tanda (corte 4, documentos)

- **Spec:** docs/12-pedidos-medico-diciembre-2.md
- **Design:** #diseno-tecnico
- **Approval:** approved

Pedido del 10/12/2026: «Dale, portá el resto del corte 4 al producto». El punto 3 de la epicrisis (PED-17) ya está en el PR #14. Este PR pone el producto al día con el resto de la maqueta del corte 4:
- la plantilla de indicaciones al alta (PED-18);
- el resumen de internación sin alta (PED-19, D13);
- el ingreso en Word además de PDF (PED-20, D12).

## Diseno tecnico

- Rama `claude/producto-pedidos-diciembre-2-corte-4`, sacada de `claude/maqueta-pedidos-diciembre-2-corte-4` (39aa7d3). El PR va contra esa rama. Sin merge a `main`.
- **Motor (puro):** `recordAtCut(rec, corte)` en `src/clinical-engine/drafts.ts` es el port de `patientAtCut`:
  - saca los registros de cronología con `date` o `insertDate` posterior al corte (los migrados sin fecha quedan);
  - deja colocados los catéteres retirados después;
  - borra los campos de egreso y los diagnósticos de egreso.

  `generateInternmentSummary(rec, corte, hoy)` reusa `generateEpicrisisDraft` en modo resumen:
  - encabezado y leyenda «no constituye epicrisis ni alta»;
  - aviso de las respuestas sin fecha cuando el corte es anterior a hoy;
  - «10. DIAGNÓSTICOS AL CORTE», sin condición al egreso ni indicaciones.
- **Word sin dependencias:** `src/server/clinical/docx.ts` es el port de `maqueta/docx.js`: ZIP sin compresión con CRC-32 y seis partes, un párrafo por línea, títulos en negrita y fecha fija (mismos bytes para el mismo texto).
- **Mismo texto para PDF y Word:** `documentPlainText` en `pdf.ts` arma encabezado, marca de borrador o versión reemplazada, paciente, motivo de enmienda, cuerpo y firma. Lo hace con los mismos datos que `documentHtml`.
- **Rutas:**
  - `/api/documentos/[id]/pdf` (sin cambios para quien la usa);
  - `/api/documentos/[id]/docx`;
  - `/api/pacientes/[code]/resumen?corte=&formato=pdf|docx|html`.

  Las tres comparten `download-routes.ts`: sesión completa, permiso `viewClinical` y un asiento de auditoría por descarga (`document.pdf`, `document.docx` o `document.summary`, con el corte y el formato). El resumen valida el corte en el servidor (desde el ingreso hasta hoy) y solo se arma para internados. No escribe nada más.
- **Plantilla (PED-18):**
  - tipo nuevo `discharge`; la plantilla `tpl-alta` es de ejemplo («A confirmar», M8);
  - se agrega por la migración `20261210150000_plantilla_indicaciones_alta` (`ON CONFLICT DO NOTHING`) y por `prisma/demo-config.json`;
  - `isAddonKind` la saca de los complementos del ingreso;
  - en el egreso, «Usar plantilla» copia el texto a las indicaciones (pide confirmar si ya tienen texto), lo guarda con el guardado automático y audita `record.discharge_template` después del guardado (el servidor verifica que lo guardado sea la plantilla);
  - no aparece si la epicrisis está firmada o la condición es «Fallecido».
- **Tamaño:** unas 860 líneas agregadas en total: ~330 de pruebas, ~190 de rutas y Word, ~180 del motor y ~160 de pantallas y CSS. No conviene partirlo: el motor, las rutas y la pantalla del resumen se verifican juntos en la e2e.

## Tasks

### TASK-001 — Resumen sin alta, Word y plantilla al alta en el producto
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Para los pacientes ficticios y la pantalla de egreso:
  - El resumen al corte de hoy y a un corte anterior es igual al de la maqueta para los 30 pacientes ficticios.
  - El resumen no cambia el estado, las secciones ni los documentos, y rechaza cortes fuera del rango y pacientes no internados.
  - El .docx es un ZIP válido con el mismo texto, línea por línea. El borrador lleva «borrador» en el nombre.
  - En la pantalla de egreso:
    - la plantilla llena las indicaciones;
    - con texto previo pide confirmar, y «Cancelar» lo deja intacto;
    - cada uso y cada descarga quedan en la auditoría.
- **Evidence:** Local, 10/12/2026:
  - `npx vitest run --exclude "tests/integration/**"` → 476/476 (29 archivos). Incluye 30 casos nuevos de contraste del resumen, 3 de `docx.test.ts` y 3 de `pdf.test.ts`, que verifican que el Word y el PDF llevan las mismas marcas según el estado.
  - tsc, eslint, depcruise, prettier y `pnpm build` en verde.
  - La pantalla del producto no se abrió localmente (sin Postgres).
  - Sin Postgres local: `tests/integration/downloads.test.ts` y `tests/e2e/documentos.spec.ts` corren en la CI del PR.
  - CI del PR #15, commit 96f711d (runs 48619010341 y 48618946575, 10/12/2026): en verde. Vitest con Postgres 565/565, incluido `tests/integration/downloads.test.ts` (3 casos). Playwright 36/36: eran 35 y suma `tests/e2e/documentos.spec.ts`.
- **Blocker:** none
