# Documentación de NeoSalud

Base documental de arquitectura, producto, UX/UI y decisiones técnicas para **NeoSalud**, el sistema de control clínico y gestión para Servicios de Neonatología / UCIN.

> **Estado actual:** maqueta navegable lista para validar con el servicio de un hospital de **Argentina** ([guía de uso](./guia-uso-maqueta.md) · [maqueta en línea](https://alejopalavecino.github.io/NeoSalud/)).  
> **Alcance Fase 1:** Sistema web standalone 100% determinístico (**sin módulos de IA**), desplegable en VPS con base limpia e importación estructurada de Excel/CSV.

---

## Mapa rápido de lectura

| Documento | Qué resuelve | Estado |
| :--- | :--- | :--- |
| [01 · Propuesta y Requisitos](./01-propuesta-y-requisitos.md) | Visión, principios clínicos, alcance Fase 1, requisitos funcionales/no funcionales, matriz RBAC y guía de validación con la clínica. | Base aprobada · 4 preguntas clínicas pendientes |
| [02 · Secciones y Recorridos](./02-secciones-y-recorridos.md) | Mapa de navegación, detalle funcional de las 9 secciones, reglas clínicas determinísticas y recorridos paso a paso para la maqueta. | Listo para maquetado |
| [03 · Diseño UX / UI](./03-diseno-ux-ui.md) | Sistema visual (evolución de `DocNeo-Demo`), tipografía, paleta, componentes, estados obligatorios, accesibilidad, responsive y guion de demo. | Listo para maquetado |
| [04 · Arquitectura y Ambientes](./04-arquitectura-y-ambientes.md) | Arquitectura de despliegue en VPS con Docker, endurecimiento de seguridad, estrategia de 4 ambientes (`dev`, `test`, `preprod`, `prod`) y modelo de dominio. | Aprobado |
| [05 · Stack Tecnológico](./05-stack-tecnologico.md) | Stack definitivo por capa (Next.js, TypeScript, PostgreSQL, Prisma), herramientas de archivos, testing e infraestructura. | Aprobado |
| [06 · Auditoría del sistema de referencia](./06-auditoria-sistema-referencia.md) | Inventario completo del sistema chileno (secciones, desplegables y ramas) y brecha con la maqueta. | Borrador |
| [07 · Hospitalización y Epicrisis en la referencia](./07-hospitalizacion-epicrisis-referencia.md) | Auditoría campo por campo: 51 secciones, 128 campos, 9 cronologías y qué se abre en cada paciente demo. | Borrador |
| [09 · Plan v3: observaciones del médico sobre el Ingreso](./09-plan-observaciones-ingreso.md) | Diseño y cortes para incorporar la devolución del médico (cobertura, Fenton/Intergrowth, patologías obstétricas, Kaiser, gases, Neocosur, SNOMED CT, texto e indicaciones, alineación) y preguntas abiertas. | Para revisar |
| [10 · Diseño de implementación](./10-diseno-implementacion.md) | Cómo se construye el producto: stack concreto, organización del código, modelo de datos, esquema declarativo, seguridad, despliegue, qué se reutiliza de la maqueta, etapas y preguntas abiertas. | Propuesta |
| [11 · Pedidos del médico de diciembre](./11-pedidos-medico-diciembre.md) | Audios del 03/12: nivel elegido por el médico, 12 cunas, aislamiento, indicaciones por nivel, exportación completa, Recepciones. | Implementado (maqueta y producto) |
| [12 · Pedidos del médico, segunda tanda](./12-pedidos-medico-diciembre-2.md) | Devolución del 10/12: diagnósticos por pestaña, eventos de cardio/neuroimagen/metabólico, hematología, epicrisis narrativa, resumen sin alta, ingreso en Word y hoja de indicaciones para enfermería y farmacia. | Decisiones D8–D13 aprobadas · 2 pendientes del médico |
| [14 · Pedidos del médico: reunión y archivos](./14-pedidos-medico-reunion-diciembre.md) | Lista de la reunión: modificar, crear y eliminar (PED-33 a 45); preguntas para validar. | En la maqueta · preguntas respondidas |
| [15 · Respuestas del médico](./15-respuestas-medico-diciembre.md) | Respuestas del 28/12 y pedidos nuevos (PED-46 a 56): dosis, peso de trabajo, hoja de indicaciones y logo del hospital, pesquisas, Obstetricia; preguntas P17 a P25 y plan. | En la maqueta · a validar con el médico |
| [16 · Epicrisis concisa e indicaciones al alta](./16-epicrisis-concisa-e-indicaciones-al-alta.md) | Pedidos del 29/12 (PED-57 y 58): epicrisis solo con lo positivo, botón y hoja de indicaciones al alta, y preguntas que quedan | En la maqueta |
| [17 · Hoja de indicaciones editable y Tablero](./17-hoja-editable-y-tablero.md) | Respuestas P17 a P25 y pedidos del 30/12 (PED-59 a 68): hoja editable con dosis final, Tablero de indicadores, N.º de caso, dos fotos en Recepciones; preguntas P26 a P35. | En la maqueta · en el producto salvo PED-61 y 63 |
| [Roadmap](./roadmap.md) | Por dónde va el producto, qué falta y qué está bloqueado. | Vigente |
| [Guía de instalación local](./guia-instalacion-local.md) | Cómo correr el producto en una computadora con Docker, usuarios de prueba y 2FA de demostración. | Disponible |
| [Guía de pruebas (QA / QC)](./guia-pruebas-qa.md) | Plan de pruebas por pantalla para una PC local: persistencia, permisos, cálculos, importación y exportación, y cómo anotar hallazgos. | Disponible |
| [Guía de producción](./guia-produccion.md) | Instalar la VPS, desplegar, respaldar y restaurar; checklist antes de cargar datos reales. | Disponible |
| [Revisión de seguridad](./revision-seguridad.md) | Hallazgos corregidos y riesgos que quedan. | 22/12/2026 |
| [Plan de contingencia](./plan-contingencia.md) | Qué hacer en la guardia si el sistema no funciona. | Borrador, a aprobar por el servicio |
| [Guía de Uso de la Maqueta](./guia-uso-maqueta.md) | Qué mostrar y qué preguntarle al servicio en cada sección, cómo leer las etiquetas «A confirmar» y guion de 15 minutos para la reunión de validación. | Disponible |
| [Registro de ADRs](./adr/README.md) | Decisiones arquitectónicas duraderas con alternativas, costos, riesgos y condiciones de revisión. | 5 aprobados |

---

## Principios innegociables del proyecto

1. **Dato clínico único:** cada hecho se registra una sola vez; de ahí derivan ingresos, epicrisis, resúmenes por sistema, tasas y exportaciones.
2. **Honestidad determinística (sin IA en Fase 1):** el sistema nunca rellena omisiones como «normal». Lo no consignado se informa como tal en la ficha; la epicrisis lleva solo lo positivo y aclara al pie que lo que no figura no está descartado (docs/16).
3. **Cero datos huérfanos:** al cambiar una respuesta condicional en un formulario, las subramas ocultas se descartan de manera limpia y auditada.
4. **Firma médica humana:** los borradores generados no validan ingresos ni egresos automáticamente; cualquier edición posterior en la ficha dispara aviso de desfasaje.
5. **Rigor epidemiológico:** todo indicador separa explícitamente *Dato*, *No aplica (fuera de riesgo)* y *En riesgo sin dato (deuda de registro)*.
6. **Seguridad desde el día 1:** datos sensibles de salud en VPS implican autenticación real, RBAC, auditoría inmutable, HTTPS, base no expuesta y backups cifrados.

---

## Referentes utilizados

- **Referente UX/UI y roles:** prototipo `DocNeo-Demo` (estética clínica calma, navegación por sidebar, perfiles, sectores y bandeja de revisión humana; excluyendo sus vistas de IA).
- **Referente funcional UCIN:** sistema de Neonatología de referencia enviado por el hospital (formulario condicional, calculadoras Fenton 2025 / Kaiser 2024 / CRIB II, líneas de tiempo por eventos, generadores determinísticos de ingreso/epicrisis, tricotomía estadística y exportación maestra).

---

## Próximo paso acordado

1. ~~Revisar y ajustar esta carpeta `docs/`.~~
2. ~~Construir la maqueta navegable con datos ficticios.~~ Hecho: 30 pacientes ficticios, ficha completa para Argentina y variables marcadas «A confirmar».
3. **Validar la maqueta con el servicio** siguiendo la [guía de uso](./guia-uso-maqueta.md): responder las 4 preguntas clínicas y marcar qué variables «A confirmar» quedan.
4. Con esas respuestas, cerrar el diccionario de datos e iniciar la implementación real por etapas (stack aprobado en [ADR-002](./adr/ADR-002-backend-ts-prisma-vs-python.md)).
