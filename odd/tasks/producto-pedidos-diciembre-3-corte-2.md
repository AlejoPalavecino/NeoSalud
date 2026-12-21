# Feature: Producto · Pedidos del médico, tercera tanda (corte 2)

- **Spec:** docs/13-pedidos-medico-diciembre-3.md
- **Design:** #diseno-tecnico
- **Approval:** approved (16/12/2026, «Pasá el corte 2 a la aplicación real»)

Pone el producto al día con el corte 2 de la maqueta (`odd/tasks/maqueta-pedidos-diciembre-3.md`, TASK-002).

## Diseno tecnico

- Rama `claude/peaceful-dirac-568u4j`, sobre el commit de la maqueta. Sin merge a `main`.
- **Respiratorio sin habilitación (PED-23):** `resolveIndications` ya no filtra por `respSupport`. El complemento «Respiratorio» va primero entre los complementos.
  - Su bloque sale, en este orden:
    1. el elegido (`indicationRespBlock`);
    2. el de la modalidad registrada;
    3. si no hay ninguno, «Soporte respiratorio:» con «Modalidad a indicar (…): _____».
  - No escribe en la cronología respiratoria (dato único).
- **Soporte a indicar (D25):**
  - `_meta.indicationRespBlock` (JSONB, sin migración). `saveMeta` lo valida como `resp-block` activo.
  - Si no queda ningún complemento `respSupport`, lo descarta (null) y audita el cambio.
  - El selector `#ind-resp-block` del picker manda `null` al quitar «Respiratorio».
  - El snapshot del borrador incluye la clave, para el aviso de desfasaje.
- **Guiones y 6.N (PED-24, D26):** `numberIndications` pone `6.N` en los encabezados (líneas que terminan en «:») y «- » en el resto.
  - La hoja de indicaciones copia la sección 6 tal cual, así que no cambia.
  - Los documentos ya validados no se reescriben.
- Rótulo de Configuración y comentarios de `schema.prisma` al día (solo comentarios: sin migración).

## Tasks

### TASK-001 — Producto al día con el corte 2 de la maqueta
- **State:** DONE
- **Depends on:** maqueta-pedidos-diciembre-3 TASK-002
- **Owner:** orchestrator
- **Acceptance:** `tests/contrast` en verde. Unit, integración, tipos, lint, dependency-cruiser, formato y build en verde. Migraciones y seed aplican. E2E del selector en verde.
- **Evidence:** Local, 16/12/2026, con PostgreSQL 16 local y las variables del CI.
  - `pnpm check`: depcruise sin violaciones, `tsc` sin errores, vitest 48 archivos y 612 tests (contraste incluido, en verde), Prettier OK.
  - Tests nuevos o ajustados:
    - `drafts.test.ts`:
      - «Respiratorio» sin soporte va primero.
      - Guiones y 6.1.
      - Bloque por modalidad, elegido a mano (no toca la cronología) y sin modalidad («_____»).
    - `tests/integration/indications.test.ts`:
      - Borrador con «Respiratorio» sin soporte.
      - El bloque elegido entra al borrador.
      - Quitar «Respiratorio» lo descarta y lo audita.
      - Rechaza un bloque que no es `resp-block`.
  - `pnpm build` OK. `prisma migrate deploy` y seed sobre base nueva OK.
  - `pnpm e2e`: 36/38 en verde, incluido `tests/e2e/indicaciones.spec.ts` (nuevo: «+ Respiratorio» habilitado sin soporte, «Soporte a indicar» CNAF, 6.N en el borrador, quitar descarta el bloque).
  - Los 2 rojos de e2e (`ingreso.spec.ts:80`, `recorrido4.spec.ts:107`) piden el PDF a Gotenberg, que no corre en este entorno: 503. En CI hay Gotenberg.
  - CI (run 49828819812, commit 93303d4, 16/12/2026) en verde: lint, tipos, tests con PostgreSQL, formato, build, migraciones y seed, y todos los recorridos e2e, incluidos los dos con PDF.
- **Blocker:** none
