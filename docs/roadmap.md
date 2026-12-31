# Roadmap del producto

Estado al 31/12/2026. Detalle de cada etapa en [docs/10 §8](./10-diseno-implementacion.md) y tareas con evidencia en [`odd/tasks/`](../odd/tasks/).

Cada etapa se cierra cuando corre en una computadora local con datos ficticios y coincide con la maqueta. La VPS (HostGator, San Pablo) se prepara al final.

| # | Etapa | Estado | Qué deja funcionando |
| :---: | :--- | :--- | :--- |
| 0 | Fundaciones | ✅ Terminada | Login con contraseña + 2FA, roles y menús, Mi cuenta, auditoría inmutable, `docker compose up` en local, CI con tests y recorridos en navegador |
| 1 | Motor y esquema | ✅ Terminada (salvo datos oficiales externos) | Cálculos clínicos, ficha, cronologías, borradores y estadísticas en TypeScript, contrastados automáticamente con la maqueta |
| 2 | Padrón y censo | ✅ Terminada | Inicio con indicadores, pendientes y mapa de cunas; ingreso rápido con ID `NEO-AAAA-NNNNNN`; encabezado del paciente y pase de sector; usuarios, permisos por rol y auditoría; 30 pacientes ficticios en la base local |
| 3 | Ficha de ingreso | ✅ Terminada | Ficha completa con guardado automático, calculadoras, diagnósticos SNOMED/CIE-10, borrador con desfasaje, firma con 2FA, enmienda, PDF y Configuración del servicio |
| 4 | Hospitalización | ✅ Terminada | «Hospitalización y epicrisis» con lista y resumen; pestañas por sistema con avance; las 7 cronologías con tabla, resumen calculado, cobertura, avisos y editor; evaluación nutricional y exámenes quincenales |
| 5 | Egreso y epicrisis | ✅ Terminada | Datos de egreso con ramas; epicrisis generada desde la internación, editable y con desfasaje; lo que falta para firmar y lo sin responder con enlace; firma con 2FA que cierra la internación (Egresado o Fallecido, cuna libre); enmienda, versiones y PDF |
| 6 | Estadísticas, exportación e importación | ✅ Terminada | Estadísticas con filtros y 7 pestañas, cada tasa con su denominador y separando «fuera de riesgo» de «dato pendiente»; Excel Maestro de 7 hojas, CSV, CSV pseudonimizado, JSON y diccionario; importación de planillas Excel con barrera de 3 identificadores y bandeja de revisión |
| 7 | Puesta en producción | 🟡 Preparada; falta la VPS | Listo y ensayado: despliegue con vuelta atrás, HTTPS, backups cifrados con restauración probada, endurecimiento y revisión de seguridad ([guía](./guia-produccion.md)). Falta: contratar la VPS, usuarios reales, capacitación y aprobar el [plan de contingencia](./plan-contingencia.md) |

**Después de la etapa 6** se sumó el [Tablero](./17-hoja-editable-y-tablero.md): 12 indicadores y 7 paneles, camas operativas por fecha y estado a los 28 días.

**Atraso con la maqueta:** PED-33 a 58, 61 y 63 (vademécum, hoja de paro, bloques respiratorios, pesquisas, epicrisis concisa, indicaciones al alta) están en la maqueta y no en el producto.

## Etapa 1 en detalle

| Tarea | Estado | Nota |
| :--- | :--- | :--- |
| Calculadora Kaiser | ✅ | Coincide con 40 casos de la calculadora oficial |
| Resúmenes de cronologías (DBP, nutrición, catéteres, ROP) | ✅ | Idénticos a la maqueta en los 30 pacientes ficticios; preguntas de DBP para el médico |
| Esquema de la ficha y las 7 cronologías | ✅ | 193 campos y las cronologías, contrastados con la maqueta |
| Borradores de ingreso y epicrisis | ✅ | Mismo texto que la maqueta en los 30 pacientes (salvo tamaño al nacer y CRIB II) |
| Estadísticas con tricotomía | ✅ | Mismas cifras que la maqueta en 18 combinaciones de filtros |
| Tamaño al nacer | 🟡 Bloqueada en parte | INTERGROWTH-21st de 24 a 32+6 listo; faltan datos oficiales de Fenton 2025 e INTERGROWTH de 33 a 42 semanas |
| CRIB II | ⛔ Bloqueada | Falta la carta original (Lancet 2003) |

## Pendientes externos

| Qué | Quién | Destraba |
| :--- | :--- | :--- |
| Tablas LMS de Fenton 2025 (ucalgary.ca/fenton) | Hospital | Fenton en ingreso y crecimiento |
| Parámetros oficiales de INTERGROWTH-21st 33–42 semanas | Hospital | Tamaño al nacer ≥ 33 semanas |
| Carta original de CRIB II (Lancet 2003;361:1789–91) | Hospital o biblioteca | CRIB II |
| 4 preguntas sobre definiciones de DBP y 2 sobre tasas de IAAS | Médico | Clasificación de DBP y densidades de incidencia definitivas |
| Lista de financiadores y plantillas de indicaciones | Médico | Catálogos reales (docs/09 §13.2) |
| Conformidad con alojar los datos en Brasil | Hospital | Carga de datos reales (etapa 7) |
| VPS, dominio y almacenamiento externo para backups | Hospital | Instalar preprod y prod (etapa 7) |
