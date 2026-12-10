# Feature: Producto · Pedidos del médico, segunda tanda (corte 1)

- **Spec:** docs/12-pedidos-medico-diciembre-2.md
- **Design:** #diseno-tecnico
- **Approval:** approved

Pedido del 10/12/2026: «Corregí el CI del corte 1». El PR del corte 1 de la maqueta (rama `claude/maqueta-pedidos-diciembre-2`) deja el contraste en rojo a propósito (93/272). Este corte pone el producto al día con esa maqueta, como en la tanda anterior (producto sobre la rama de la maqueta).

## Diseno tecnico

- Rama `claude/producto-pedidos-diciembre-2-corte-1`, sale de `claude/maqueta-pedidos-diciembre-2`; el PR va contra esa rama. Sin merge a `main` (publica Pages).
- Motor y esquema (puros) replican la maqueta: iNO en VMC/VAFO con ppm y días, BiPAP como opción `legacy` (solo se muestra si el registro ya la tiene), fórmula especial y probióticos, hematología en cuatro secciones (`h-blood`, `h-transfusion`, `h-bili`, `h-hemato`) con fototerapia como rama de hiperbilirrubinemia, y el registro de transfusiones justo después de su pregunta (`after`).
- Plantillas: columna `modalities` y `kind` «resp-block»; «Respiratorio» suma el bloque de la modalidad actual; encabezados sin número e indicaciones numeradas seguidas.
- Migración `20261210120000_plantillas_servicio_hematologia`: textos del servicio solo donde el texto sigue igual al de ejemplo (los editados se respetan), bloques respiratorios nuevos, y los datos de `h-hemato` pasan a sus secciones nuevas. Fototerapia «Sí» → hiperbilirrubinemia «Sí» (implícita); con «No» no se deduce nada: queda guardada y oculta hasta responder hiperbilirrubinemia.
- «Ver protocolo» muestra la síntesis de niveles (`src/reference-data/level-protocol.ts`) sin datos institucionales; el enlace configurable abre el documento completo.
- Un solo commit: el contraste solo pasa con todo junto (motor, esquema y pruebas portadas). ~570 líneas de autoría + cohorte demo y SQL generados.

## Tasks

### TASK-001 — Producto al día con el corte 1 de la maqueta
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** `tests/contrast` en verde (272/272); unit, tipos, lint, dependency-cruiser y build en verde; migración y seed aplican en Postgres; integración y e2e en verde en CI.
- **Evidence:** Local, 10/12/2026: `npx vitest run --exclude "tests/integration/**"` → 403/403 (contraste 272/272; antes 93 rojos). `pnpm typecheck` sin errores; `eslint --ignore-pattern ".claude/**" .` exit 0; `depcruise src` sin violaciones; `prettier --check` solo avisa en `.claude/worktrees` (copia vieja fuera del repo); `pnpm build` OK. Cohorte demo regenerada con `scripts/export-demo-cohort.ts` (el aviso de `hydroSurgery` ya existía antes). CI del PR #10 (run 48559371437, 10/12/2026): vitest con Postgres 480/480 (42 archivos), `prisma migrate deploy` aplica `20261210120000_plantillas_servicio_hematologia` y el seed, Playwright 34/34.
- **Blocker:** none
