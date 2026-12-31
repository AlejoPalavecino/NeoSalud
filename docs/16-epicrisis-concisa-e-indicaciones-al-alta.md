# 16 · Epicrisis concisa e indicaciones al alta (29/12/2026)

> **Qué es:** los pedidos que mandó el médico el 29/12/2026 después de revisar la epicrisis en la maqueta. Primero va a la maqueta; el producto (`src/`) se pone al día después (§5).

## 1. Qué pidió

| Mensaje | Qué se entiende | Pedido |
| :--- | :--- | :--- |
| «para agregar un botón de indicaciones al alta, plantilla» | Un botón a la vista que abra las indicaciones al alta con la plantilla del servicio, y una hoja para entregar | PED-58 |
| «incluye muchos datos como "sin consignar" […] si un paciente ingresa 2 o 3 días por ictericia casi no vamos a completar nada de neuro, nutrición, etc. La epicrisis debe ser concisa, limitada a lo positivo» | La epicrisis escribe solo lo que se registró y es positivo | PED-57 |
| «está bien en "hospitalización" te marque lo incompleto, pero en epicrisis creo que debe tomar lo positivo» | Los contadores de «sin responder» de Hospitalización no cambian | — |

**Qué había antes.** La plantilla ya existía (PED-18), pero estaba en una barra al final del formulario de egreso y no tenía hoja propia. La epicrisis tenía siempre 12 apartados, con «sin responder» en cada dato vacío.

## 2. Reglas

### PED-57 · Epicrisis solo con lo positivo

| Dato en la ficha | En la epicrisis |
| :--- | :--- |
| Sin responder, «Desconocido», «No consignado», «No aplica» | No sale |
| Contestado «No», «Ninguno», «Sin patología» | No sale (P26) |
| Positivo («Sí», un valor, un episodio) | Sale |
| Resultado de un estudio, pesquisa, vacuna o serología | Sale aunque sea normal: es un resultado, no un hueco |
| Corticoides antenatales «No recibió» | Sale: cambia el riesgo del bebé |
| Serología materna reactiva | La conducta con el bebé sale siempre, también si es «No» |

- **Apartados:** el que no tiene nada para contar no se escribe, y los demás se numeran corridos.
- **Nada positivo se pierde.** Hay una prueba que recorre cada pregunta de Hospitalización y Egreso y verifica que su respuesta positiva llegue al texto. Con eso entraron datos que la epicrisis no tenía: hiperbilirrubinemia y su tratamiento, grupo y Coombs, trombocitopenia, colonización, drenaje pleural, cirugía de la enterocolitis, vitamina B12, otros procedimientos y estado al egreso. Es un apartado nuevo, «Evolución hematológica».
- **Motivo de ingreso:** se sigue copiando el ingreso firmado (PED-17), sin los «Sin responder» ni los `_____`. El texto del médico no se toca: «sin responder a estímulos» queda. Los «No» del ingreso firmado se copian, porque son parte de ese documento.
- **Antecedentes perinatales:** si el ingreso firmado ya los trae, solo va lo que ese texto no tiene o lo que cambió después de la firma.
- **Medicación al alta «No»:** dice «no requiere». Antes decía «Sin responder».
- **No se afirma nada sobre lo que falta.** Al pie: «Se informa solo lo positivo registrado en la ficha. Que un dato no figure no significa que se haya descartado.»
- **Lo que falta se ve antes de firmar,** en la pantalla: la lista de pestañas con respuestas pendientes, cada una con su enlace. No impide firmar.
- **Resumen de internación** (bebé todavía internado): sin cambios, sigue marcando lo que falta (P27).
- **Epicrisis ya guardadas:** los borradores sin editar y las de ejemplo se rearman solos. Las firmadas o editadas por una persona no se tocan.

### PED-58 · Botón «Indicaciones al alta»

- Está arriba, junto a «Generar epicrisis». No aparece si la condición es «Fallecido».
- Abre el texto del egreso o, si está vacío, la plantilla del servicio, editable. Debajo se ve la hoja como va a salir.
- **Dato único:** es el mismo campo «Indicaciones y controles» que toma la epicrisis. La medicación se lee de «Medicación al alta».
- Abrir y cerrar no guarda la plantilla. Lo que se escribe o se descarga queda en la ficha y en la auditoría.
- Avisa si quedan `_____` o si la medicación está sin responder. No impide descargar.
- Sale en Word y PDF, con el logo y lugar para la firma. Lleva «BORRADOR · SIN VALIDAR» hasta validar la epicrisis; después copia el texto firmado.

## 3. Aceptación

| PED | Cómo se comprueba |
| :---: | :--- |
| 57 | Bebé internado 3 días por ictericia: seis apartados, sin neurología, nutrición ni respiratorio, y sin ningún «sin responder» |
| 57 | Los 30 pacientes ficticios: ningún hueco escrito, numeración corrida y texto más corto que el anterior |
| 57 | Cada respuesta positiva de la ficha cambia el texto de la epicrisis |
| 58 | Desde el botón: plantilla, edición, hoja en Word y PDF, y el mismo texto en la epicrisis |

Pruebas: `node maqueta/tests/verificar-pedidos-7.js`. Para verlo: *Emma Acosta* (cinco días por ictericia, firmada) y *Agustina Medina* (internada, para usar la plantilla).

## 4. Preguntas para el servicio

El número es el mismo que se ve en los carteles de la maqueta.

| # | Quién | Pregunta | Mientras tanto |
| :---: | :--- | :--- | :--- |
| P26 🟡 | Médico | Lo contestado «No» tampoco sale (por ejemplo, convulsiones: No), y los resultados normales sí. ¿Está bien? | Como dice §2 |
| P27 🟡 | Médico | El **resumen de internación**, para el bebé que sigue internado, ¿también va solo con lo positivo? | Sigue marcando lo que falta |
| P28 🟡 | Médico | Falta el **texto** que usa el servicio para las indicaciones al alta | El de ejemplo, marcado como tal |

P24 se respondió: los códigos quedan en la epicrisis, después del diagnóstico ([docs/17](./17-hoja-editable-y-tablero.md)). P26 a P28 siguen abiertas.

## 5. Plan

1. Maqueta: PED-57 y PED-58. Hecho (PR #25) y publicado el 30/12/2026.
2. Validar con el médico y cerrar §4.
3. Producto (`src/`): PED-57 y 58, junto con PED-33 a 56 ([docs/15 §6](./15-respuestas-medico-diciembre.md)).

Hasta el paso 3, el producto arma la epicrisis completa. La maqueta conserva ese armado con `{ complete: true }` y las pruebas de contraste comparan contra él.

Tablero: [`odd/tasks/maqueta-epicrisis-concisa.md`](../odd/tasks/maqueta-epicrisis-concisa.md).
