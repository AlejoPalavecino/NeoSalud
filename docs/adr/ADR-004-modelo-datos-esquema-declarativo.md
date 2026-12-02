# ADR-004 · Modelo de datos: núcleo relacional + ficha en JSONB validada por un esquema declarativo

- **Estado:** Aprobado (02/12/2026)
- **Fecha:** 2026-12-02
- **Requisitos afectados:** RF-04 (ramas condicionales), RF-07 (desfasaje), RF-14 (estadísticas), RF-15 (diccionario y exportación), RF-16 (auditoría), RNF Concurrencia
- **Contexto ampliado:** [docs/10 §3 y §4](../10-diseno-implementacion.md)

---

## Contexto

La ficha clínica de NeoSalud tiene unos 210 campos solo en el Ingreso, más los de egreso y los de 7 cronologías distintas. Muchos campos existen únicamente si se abrió una rama (`showIf`) y, al cerrarla, deben descartarse. Durante la validación de la maqueta el diccionario cambió en casi cada reunión con el médico (docs/09), y seguirá cambiando en los primeros meses de uso.

docs/04 §4 listaba tablas por tema (`admission_records`, `respiratory_events`, `nutrition_events`…) sin definir si cada variable es una columna.

## Alternativas

| Alternativa | Ventajas | Desventajas |
| :--- | :--- | :--- |
| **1. Todo relacional: una columna por variable** | Restricciones en la base; consultas SQL directas para cualquier variable. | Cada variable nueva o cambio de opciones es una migración. Cientos de columnas casi siempre vacías por las ramas. La lógica de ramas queda repartida entre el esquema y la base. Dos fuentes de verdad para el diccionario. |
| **2. EAV (una fila por campo y valor)** | Flexible. | Lento y difícil de consultar, de validar y de auditar. Antipatrón conocido. |
| **3. Núcleo relacional + secciones en JSONB validadas por el esquema declarativo (elegida)** | Una sola definición (el esquema) genera formulario, validación, poda de ramas, diccionario, plantillas y exportación. Agregar una variable no toca la base. Control de versión por sección, que es lo que pide el RNF de concurrencia. | La base no valida el contenido del JSONB por sí sola: la validación es del servidor. Consultar una variable puntual por SQL es menos cómodo. |

## Decisión

1. **Tablas relacionales** para identidad y estructura: `patients`, `admissions`, `sector_stays`, `users`, `sessions`, `roles`, catálogos, `admission_diagnoses`, `clinical_documents`, `import_batches`, `import_rows`, `audit_logs`.
2. **`record_sections`**: una fila por internación y sección de la ficha (identificación, embarazo, parto, recepción, …, egreso) con `data jsonb`, `derived jsonb` (resultados del motor), `schema_version` y `version` (concurrencia optimista).
3. **`clinical_events`**: una fila por evento de cronología, con columnas comunes (`kind`, `day_of_life`, `occurred_at`, `version`) y `data jsonb` según el tipo.
4. **Columnas promovidas** en `admissions` (EG, peso al nacer, sexo, fechas, sector, condición de egreso) que el servidor actualiza en la misma transacción, para filtros e índices.
5. **Todo JSONB se escribe y se lee a través de Zod** generado desde `packages/clinical-schema`. Nunca se escribe JSONB sin pasar por el esquema.
6. Los cambios de significado de un dato se resuelven con **migraciones de datos en TypeScript** versionadas, que suben `schema_version`.

## Consecuencias

- **Positivas:** el ritmo de cambios del diccionario no frena el desarrollo; el diccionario exportado siempre coincide con lo que se carga; la auditoría guarda el diff de campos de cada sección; las estadísticas usan el mismo motor que la pantalla.
- **Compromisos:** disciplina estricta de pasar todo por el esquema (lo refuerzan tests y la revisión de código); las consultas ad hoc para investigación se hacen sobre la exportación o sobre vistas SQL generadas desde el esquema, no sobre el JSONB a mano.

## Condición para reconsiderar

Si el diccionario se estabiliza y aparecen consultas SQL frecuentes sobre variables puntuales, esas variables se promueven a columnas (o a vistas materializadas generadas desde el esquema) sin cambiar el resto del modelo.
