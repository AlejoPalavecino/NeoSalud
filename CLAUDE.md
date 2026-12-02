# NeoSalud

Sistema web de control clínico y gestión para un Servicio de Neonatología / UCIN de Argentina.
Lo construye una sola persona con Claude Code. Documentación en `docs/` (empezar por `docs/10-diseno-implementacion.md`).

## Reglas clínicas innegociables

- **Nunca inventar datos clínicos.** Lo no registrado es «Sin responder» (`MISSING`), nunca «normal», «No» ni 0.
  Un valor vacío es `null` (`num("")` → `null`).
- **Sin IA en el núcleo** (ADR-001). Los cálculos son fórmulas publicadas, con tests contra casos oficiales.
- **Cero datos huérfanos:** al cerrarse una rama `showIf`, sus subcampos se descartan en el servidor y se auditan.
- **Dato único:** cada dato se carga en un solo lugar; en otros se muestra leído («tomado de …»).
- **Firma humana:** un documento validado no se modifica; se enmienda con una versión nueva y motivo.
- **Sin datos de pacientes** en logs, tests, seeds ni commits. Solo casos ficticios.

## Arquitectura (docs/10 §2)

- `src/app`, `src/components`: pantallas. **No usan Prisma**: llaman a `src/server`.
- `src/server/<módulo>`: dominio. Orden fijo: autorizar → validar (Zod) → podar ramas → guardar con versión → auditar.
- `src/clinical-engine`, `src/clinical-schema`, `src/reference-data`: **puros**. Sin React, Next, Prisma ni módulos de Node.
  `pnpm lint` (dependency-cruiser) falla si se rompe esta regla.
- La ficha clínica se guarda por sección en JSONB validado por el esquema declarativo (ADR-004).
- `maqueta/` es la maqueta de validación en HTML/JS puro. Es la especificación de comportamiento; no se importa desde `src/`.

## Comandos

```bash
pnpm dev            # servidor de desarrollo
pnpm check          # lint + reglas del motor + tipos + tests + formato (correr antes de cada commit)
pnpm build          # build de producción
pnpm test:watch     # tests en modo observación
```

## Convenciones

- Código en inglés; textos de pantalla, comentarios, documentación y commits en castellano (Argentina).
- Fechas visibles en dd/mm/aaaa (`fmtDate`). EG como `24+2`. Pesos con separador de miles (`1.120 g`).
- Todo cálculo nuevo del motor lleva tests; las calculadoras clínicas, contra casos de la fuente oficial.
- Un commit por tarea de `odd/tasks/`, con `pnpm check` en verde y la evidencia anotada en la tarea.
