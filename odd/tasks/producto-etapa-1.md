# Feature: Producto · Etapa 1 (motor clínico y esquema)

- **Spec:** #especificacion
- **Design:** #diseno-tecnico
- **Approval:** approved (plan de etapas, docs/10 §8)

## Especificacion

Pasar a TypeScript, con tests, la lógica pura de la maqueta (`maqueta/engine.js`, `maqueta/schema.js`, `maqueta/timelines.js`) y reemplazar las tablas aproximadas por fuentes oficiales. Al terminar, las etapas 2 a 6 usan este motor tanto en el navegador como en el servidor.

Contraste con la maqueta: cada función portada da el mismo resultado que la maqueta para los 30 pacientes ficticios de `maqueta/cohort.js`, salvo diferencias deliberadas anotadas en la tarea (por ejemplo, no asumir datos faltantes).

## Diseno tecnico

- `src/reference-data`: coeficientes y catálogos con fuente y fecha de verificación. Sin lógica.
- `src/clinical-engine`: funciones puras. Tests contra casos oficiales cuando existen.
- `src/clinical-schema`: esquema declarativo tipado; de él salen Zod, la poda de ramas y el diccionario (ADR-004).
- Ninguno importa React, Next, Prisma ni Node (dependency-cruiser).

## Tasks

### TASK-001 — Calculadora Kaiser
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Modelos 2017 y 2024 con coeficientes en `reference-data`; los 40 casos de la calculadora oficial (`maqueta/tests/kaiser-casos.json`) coinciden con tolerancia 0,05 por 1.000; recomendaciones por examen; lista de datos faltantes en lugar de asumir.
- **Evidence:** 2026-12-02 · `src/clinical-engine/kaiser.ts` + `src/reference-data/kaiser.ts`. 46 tests: 40 casos oficiales en verde y 6 de «no inventar datos». Diferencias deliberadas con la maqueta: los días de EG vacíos ya no se toman como 0 (la calculadora oficial los pide) y sin incidencia local no se calcula (la maqueta usaba 0,5 por defecto).
- **Blocker:** none

### TASK-002 — Tamaño al nacer: Fenton e Intergrowth-21st oficiales
- **State:** BLOCKED
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Peso, talla y PC por sexo y EG con los coeficientes oficiales de cada referencia (fuente y licencia anotadas); Z, percentil y PEG/AEG/GEG; «fuera de rango de la referencia» fuera de su cobertura; aviso de discordancia entre referencias; tests contra las calculadoras oficiales en 24, 32 y 40 semanas.
- **Evidence:** 2026-12-02 (parcial) · INTERGROWTH-21st muy prematuros (24+0 a 32+6, Villar 2016) implementado en `src/clinical-engine/growth.ts` con las ecuaciones publicadas; 9 filas de las tablas oficiales de z-score (peso varones, talla mujeres, PC varones a 24, 28 y 32 semanas) reproducidas en los 7 valores de z. Fuera de rango, sexo indeterminado y faltantes: no calcula y dice por qué.
- **Blocker:** (1) **Fenton 2025** (Fenton, Elmrayed, Alshaikh, Paediatr Perinat Epidemiol 2025): las tablas LMS no son públicas; se piden a ucalgary.ca/fenton (gratis para hospitales y uso individual con licencia Creative Commons; uso comercial con licencia aparte). Lo ideal es que las pida el hospital. (2) **INTERGROWTH-21st 33+0 a 42+6** (Villar 2014): modelo Skew-t con una tabla de parámetros por día que no está publicada en el artículo; la única copia accesible es secundaria (paquete gigs, GPL-3). Pedir el archivo oficial a intergrowth21st@tghn.org y confirmar permiso de uso en software.

### TASK-003 — CRIB II con la tabla publicada
- **State:** BLOCKED
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Tabla de Parry 2003 (peso × EG × sexo, temperatura, exceso de base) con combinaciones válidas; aplica de 22 a 32 semanas (docs/09 §13.2); tests contra la tabla.
- **Evidence:**
- **Blocker:** La grilla peso × EG × sexo de CRIB II está en la carta original (Parry, Tucker, Tarnow-Mordi, Lancet 2003;361:1789–91), de pago; no se encontró en ninguna fuente abierta confiable. Las tablas de temperatura y exceso de base y la ecuación de mortalidad sí están en una fuente curada (MDM Portal, Univ. Heidelberg). Falta el artículo original (biblioteca del hospital o universidad).

### TASK-004 — Resúmenes de las cronologías
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Respiratorio (días por modalidad, FiO₂, O₂ a 28 d y 36 s, DBP Jensen y Bancalari), nutrición (NPT, inicio enteral, 100 cc/kg, fortificación), catéteres (días por tipo), peor ROP, según la cobertura declarada de cada cronología; resultados iguales a la maqueta para la cohorte ficticia.
- **Evidence:** 2026-12-02 · `src/clinical-engine/hospitalization.ts`: respiratorio (días por modalidad, FiO₂ máx. del día 0, O₂ a 28 d y 36 s, Jensen, Bancalari), nutrición, catéteres y peor ROP. La fecha de corte entra como parámetro (la maqueta la tenía fija). **Contraste con la maqueta**: los 30 pacientes ficticios dan resultados idénticos (`tests/contrast/hospitalization.test.ts`). Diferencias deliberadas, con tests: cánula sin flujo registrado a las 36 sem → «No evaluable» (la maqueta asumía 0 L/min = grado 1) y FiO₂ sin registrar → Bancalari «No evaluable» (la maqueta asumía 21 %). Preguntas para el médico anotadas en el resumen de la etapa (definiciones de DBP).
- **Blocker:** none

### TASK-005 — Esquema declarativo tipado
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** Las 6 secciones de ingreso, el egreso y las 7 cronologías en TypeScript; Zod generado; poda de ramas `showIf` que devuelve lo descartado; diccionario de datos generado; tests con ramas anidadas (patologías obstétricas, reanimación).
- **Evidence:** 2026-12-02 (parcial) · Ingreso, hospitalización y egreso: 27 secciones y 175 campos generados desde `maqueta/schema.js` a `src/clinical-schema/sections/*.ts` (mismo contenido, tipado); microorganismos pasan a catálogo. `logic.ts`: visibilidad (ramas anidadas, casillas, `anyOf`, contexto del motor para Kaiser/Neocosur/prematuros), poda que devuelve lo descartado sin modificar la entrada, Zod estricto por sección («Sin patología» excluyente, rangos, opciones), variables núcleo faltantes y diccionario de datos generado. 18 tests unitarios. **Contraste con la maqueta** (`tests/contrast/`): se carga la maqueta en Node y, para los 30 pacientes ficticios y cada pregunta padre con cada respuesta posible, la maqueta y el producto descartan exactamente los mismos campos (más de mil comparaciones). 2026-12-02 (cierre) · Las 7 cronologías en `src/clinical-schema/timelines.ts` (campos, condiciones por registro, Zod con obligatorios, poda por registro) y su normalización y avisos en `src/clinical-engine/timelines.ts`. **Contraste con la maqueta**: normalización (día de vida, vía nutricional, días del catéter, catéter asociado) y avisos idénticos en las 7 cronologías de los 30 pacientes. Hallazgo: la cohorte demo de la maqueta tiene 13 valores heredados fuera de sus propias listas (p. ej. «Inicio NPT», «Shock séptico» como motivo de transfusión); el producto no los acepta, quedan documentados en `tests/contrast/timelines.test.ts` y se mapean al cargar la cohorte (etapa 2).
- **Blocker:** none

### TASK-006 — Borradores de ingreso y epicrisis
- **State:** DONE
- **Depends on:** TASK-004, TASK-005 (TASK-002 y 003 completan solo las líneas de tamaño y CRIB II)
- **Owner:** orchestrator
- **Acceptance:** Texto de ingreso y epicrisis como en la maqueta (docs/09 §9), «Sin responder» en lo no registrado, snapshot y desfasaje por campo, conservación de lo completado a mano.
- **Evidence:** 2026-12-02 · `src/clinical-engine/drafts.ts` (ingreso, epicrisis, snapshot, desfasaje, conservación de lo completado, marcadores pendientes), `record.ts` (registro clínico que consume el motor), `scores.ts` (Neocosur, trastornos hipertensivos, CRIB II, tamaño al nacer) y catálogo de 39 diagnósticos con SNOMED CT en `reference-data`. **Contraste con la maqueta**: ingreso y epicrisis de los 30 pacientes ficticios idénticos línea por línea, salvo las líneas que difieren a propósito (Fenton e Intergrowth, CRIB II: «pendiente de datos oficiales» en lugar de valores aproximados). Prueba de mutación: cambiar una palabra hace fallar los 30. Tests unitarios: borrador sin datos no afirma normalidad, 6 marcadores de examen físico que impiden firmar, desfasaje con valor anterior y nuevo, regeneración que conserva lo completado.
- **Blocker:** none

### TASK-007 — Estadísticas con tricotomía
- **State:** DONE
- **Depends on:** TASK-004, TASK-005
- **Owner:** orchestrator
- **Acceptance:** Cada tasa separa dato, no aplica y sin dato; densidades por 1.000 días-dispositivo; resultados iguales a la maqueta para la cohorte ficticia.
- **Evidence:** 2026-12-02 · `src/clinical-engine/statistics.ts`: filtros (período, desenlace, sexo, procedencia, sector, EG, peso), tricotomía (dato / no aplica / sin dato) para DBP, ROP, HIV, NEC, DAP, IAAS, sepsis precoz y tardía, mortalidad con desenlace conocido, densidades por 1.000 días-catéter y días-ventilador, lactancia exclusiva al alta y estadía. **Contraste con la maqueta**: resultados idénticos para los 30 pacientes en 18 combinaciones de filtros (`tests/contrast/statistics.test.ts`), con casos en las tres partes de la tricotomía. Definiciones a confirmar con el médico (se mantuvieron como en la maqueta): la tasa «por 1.000 días-ventilador» cuenta toda neumonía como evento, no solo la asociada a ventilación; y la de días-catéter cuenta todo episodio con foco «Asociado a catéter».
- **Blocker:** none
