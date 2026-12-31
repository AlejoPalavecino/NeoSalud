# 15 · Respuestas del médico y pedidos nuevos (28/12/2026)

> **Sigue en [docs/16](./16-epicrisis-concisa-e-indicaciones-al-alta.md)** (29/12/2026): epicrisis solo con lo positivo e indicaciones al alta. **Las preguntas P17 a P25 se respondieron el 30/12/2026:** [docs/17 §1](./17-hoja-editable-y-tablero.md).
>
> **Qué es:** las respuestas a las preguntas de [docs/14 §4](./14-pedidos-medico-reunion-diciembre.md), más las correcciones y los pedidos que mandó después de probar la maqueta. Primero va todo a la maqueta; el producto (`src/`) se pone al día después (§6).

Fuentes: mensajes del médico hasta el 28/12/2026 y el Excel `HE_Neo_Indicaciones_compacta_v4_margenes.xlsx`, en blanco, con el logo del hospital adentro. Su vademécum, sus vías y su lista de dieta son **idénticos** a los ya cargados (653, 17 y 39): no hay nada que actualizar.

## 1. Respuestas a las preguntas de docs/14

| # | Respuesta | Qué cambia |
| :--- | :--- | :--- |
| 1 | Dobutamina: ampolla de 12,5 mg/mL | **Corrige la dosis:** el volumen a extraer pasa a ser 4 veces mayor |
| 2 | A 1 mL/h = 20 µg/kg/min está bien; se usa entre 6 y 10 según el contexto | Se saca el aviso y se muestra el uso habitual |
| 3 | Primera semana, peso al nacer. Desde el día 8, lo define el médico | **Nuevo:** «Peso de trabajo» (PED-47) |
| 4 | El volumen final incluye la droga | Queda como estaba. Escribió «los 4 ml»; ver P23 |
| 5 | Survanta 25 mg/mL (4 u 8 mL) y Curosurf 80 mg/mL (1,5 o 3 mL), las dos | Se agrega Survanta; dosis a confirmar (P17) |
| 6 | Adenosina: peso × 0,1 ÷ 3 | Cambia 1 % |
| 7 | Decimales como la hoja de referencia | Un decimal desde 1 mL; ver P19 |
| 8 | Tubo: < 1,2 kg 2,5 · de 1,2 a 2,2 kg 3 · > 2,2 kg 3,5 | Con 1.200 g justos pasa de 2,5 a **3,0 mm** |
| 9 | La segunda hoja, por ahora no | Fuera de esta etapa |
| 10 | El vademécum es de Farmacia del hospital; lo modifica la jefatura | Ya funcionaba así |
| 11 | El día empieza a las 6; turnos de 6 h; el último casillero es el de las 5 | Cuadrícula de 6 a 5, con los turnos marcados |
| 12 | AABR: pasa, no pasa o refiere, no realizado | PED-53 |
| 13 | Ictericia es siempre Básico: un UCI o UTI nunca ingresa por fototerapia | El modelo solo se ofrece en Cuidados especiales |
| 14 | Texto completo de Ictericia | PED-50 |
| 15 | El halo está en desuso | Se elimina la opción |
| 16 | Rocuronio: 0,6 mg/kg | **Corrige la dosis:** 6 veces mayor |
| A | Logo: venía dentro del Excel | PED-49 |
| B | Excel de indicaciones en blanco | PED-51 |
| C | Textos de VMI, VNI, CNAF y naricera | Coinciden con los cargados; falta alta frecuencia (P22) |

## 2. Lista de cambios

### 2.1 Modificar

| PED | Qué cambia | Dónde | Estado |
| :--- | :--- | :--- | :--- |
| 46 | Dosis, ampollas, tubo, adenosina, surfactantes y decimales | Hoja de paro | En la maqueta |
| 48 | Mejor formato de la hoja impresa | Hoja de paro | En la maqueta |
| 50 | Respiratorio sin halo; Ictericia con el texto del servicio y solo en Básico | Ingreso → Indicaciones | En la maqueta |
| 51 | Hoja de indicaciones con el formato del Excel del servicio, en Excel y en PDF | Ingreso → Descargar indicaciones | En la maqueta |
| 52 | Una sola evaluación nutricional: la seriada, con las curvas | Nutrición y crecimiento | En la maqueta |
| 53 | «Pesquisa endocrino-metabólica» (sin «FEI»), «EOA» y «AABR» | Prematurez y screening, egreso, epicrisis | En la maqueta |
| 54 | Los diagnósticos salen sin códigos SNOMED CT ni CIE-10 | Texto del ingreso | En la maqueta |

### 2.2 Crear

| PED | Qué se crea | Dónde | Estado |
| :--- | :--- | :--- | :--- |
| 47 | **Peso de trabajo**, con historial | Nutrición y crecimiento; hoja de paro; indicaciones | En la maqueta |
| 49 | Logo y nombre del Hospital Español en todos los documentos | Ingreso, epicrisis, resúmenes, paro, indicaciones | En la maqueta |
| 53 | Pesquisa endocrino-metabólica **ampliada** (Sí / No) | Prematurez y screening | En la maqueta |
| 55 | Usuario y rol de **Obstetricia**: solo carga recepciones | Administración y Recepciones | En la maqueta |
| 56 | Origen de la foto: cartilla, libro de partos o carnet perinatal | Recepciones | En la maqueta |

### 2.3 Eliminar

| Qué se saca | Por qué |
| :--- | :--- |
| Halo como soporte a indicar | En desuso |
| Recuadro «Controles de peso, talla y CC» | Duplicaba la evaluación seriada. **Los controles ya cargados no se pierden:** pasan a la tabla que queda |
| Hoja «Farmacia» del Excel | El formato del servicio es una sola hoja, con firma de médico y de farmacia |
| Avisos de dobutamina y selector de peso de la hoja de paro | Resueltos por las respuestas 1, 2 y 3 |

### 2.4 Ya estaba bien

- **Catéteres umbilicales.** La fórmula del médico (CUV = CUA ÷ 2 + 1) da lo mismo que la cargada: (3 × peso + 9) ÷ 2 + 1 = 1,5 × peso + 5,5. Se reescribe como él la dijo.
- **Vademécum:** lo modifica la jefatura.
- **Bloques respiratorios** de VMI, CNAF y naricera de bajo flujo.

## 3. Reglas y aceptación

| PED | Regla | Aceptación |
| :--- | :--- | :--- |
| 46 | Fórmulas de §1. El cálculo no redondea; la vista, sí | A 1.755 g: dobutamina 4,04 mL, rocuronio 1,053 mL, adenosina 0,0585 mL |
| 47 | Hasta el día 7, peso al nacer. Desde el día 8 lo define un médico, con fecha, valor y motivo si no es un peso medido. Lo definido en la primera semana no vale después del día 7. Sin definir, se usa el último peso real **y se avisa**. Nacimiento = día 0, como en su Excel | La hoja de paro y la de indicaciones usan el mismo peso y dicen de dónde sale |
| 48 | Una A4, con logo, datos del bebé arriba y las dosis de urgencia destacadas. «No usar en pacientes» sigue arriba y abajo, sin tapar números | Una página; nada cortado |
| 49 | El logo viene cargado y se puede cambiar en Configuración | Está en pantalla, PDF, Word y Excel |
| 50 | Un estado guardado con halo elegido lo pierde, y queda en la auditoría | Con nivel UCI o UTI no se ofrece Ictericia |
| 51 | Copia la sección 6 del ingreso, renglón por renglón; no interpreta ni elige medicamentos | Ninguna línea se pierde; el Excel abre, se edita y no está protegido |
| 52 | Los 5 controles fijos y los de otra fecha, en una tabla y en orden. Cada velocidad se calcula desde el último control que trae **esa** medida | Un control con fecha libre se carga y se borra desde esa tabla; aparece en las curvas |
| 53 | «Normal» pasa a «Pasa» y «Alterado» a «No pasa / refiere». «Sin resultado aún» queda sin responder, con auditoría | Ningún texto visible dice FEI, OEA ni ABR |
| 54 | Los códigos siguen en la ficha y en la exportación | El ingreso de los 30 pacientes no trae códigos |
| 55 | Sin acceso a historias, estadísticas ni exportación. No interna | Entrando como obstetra solo se ve Recepciones |
| 56 | Sin datos del bebé o de la madre no se guarda la recepción. La foto no se guarda | Con la foto y nada más, no se agrega un renglón |

## 4. La foto de Recepciones no carga los datos: hay que decidir

Lo que vio el médico no es una falla: **la aplicación no lee fotos**. Se decidió el 22/12/2026 (sin IA en esta etapa, ADR-001). Lo que sí estaba mal es que dejara guardar un renglón vacío; eso se corrige (PED-56).

Para que la foto complete el formulario hace falta reconocer letra manuscrita. Opciones:

| Opción | A favor | En contra |
| :--- | :--- | :--- |
| **A. Seguir a mano,** con la foto al lado (hoy) | Nada sale del hospital | No ahorra tipeo |
| **B. Lectura automática como borrador:** propone los datos y una persona confirma cada uno | Es lo que espera el médico; no toca el núcleo clínico | Los datos de la madre y del bebé van a un proveedor externo: hay que revisar ADR-001, la Ley 25.326, el contrato y el costo |
| **C. El obstetra carga el formulario desde el celular** (PED-55), sin foto | El dato entra una sola vez, donde se origina | Depende de que obstetricia lo adopte |

**Recomendación:** C ahora, porque ya queda armado, y B como proyecto aparte, con su ADR. En las dos, la cartilla, el libro y el carnet sirven como origen.

## 5. Preguntas que quedan

Siguen la numeración de docs/14. Mientras estén abiertas, la maqueta las muestra con el mismo número.

| # | Para quién | Pregunta | Qué hace la maqueta |
| :--- | :--- | :--- | :--- |
| P17 ✅ | Médico | **Survanta:** ¿4 mL/kg (100 mg/kg) en cada dosis? No mandó la dosis | Usa 4 mL/kg, la del [prospecto](https://www.rxabbvie.com/pdf/survanta_pi.pdf). No es la misma en mg/kg que Curosurf (200 y después 100) |
| P18 ✅ | Médico | **Vasopresina:** en un mensaje dice 0,0002-0,0012 y en otro «0.002 a 0.0012», que está al revés. ¿Es 0,0002 a 0,0012 UI/kg/min? | Muestra 0,0002 - 0,0012, como la hoja de referencia |
| P23 ✅ | Médico | **Infusiones:** escribió «los 4 ml». ¿Son los **24** mL de la hoja? | Calcula para 24 mL |
| P19 ✅ | Médico | **Decimales:** con uno solo, la adenosina de un bebé de 600 g diría 0 mL y la de 1.755 g, 0,1 en lugar de 0,058. ¿Está bien dejar 2 o 3 en los volúmenes menores de 1 mL? | Un decimal desde 1 mL; dos por debajo; tres si es menos de 0,1 |
| P20 ✅ | Médico | **«N.º caso»** del Excel: ¿es la historia clínica u otro número? | Pone la HC, escrita como «HC …» |
| P21 ✅ | Médico | **CPAP:** ¿el renglón va con PIM, FR y Ti, o esos son solo de NIPPV? | El mismo renglón en los dos, como lo mandó |
| P22 ✅ | Médico | **Alta frecuencia:** falta el texto | Queda «_____» para completar |
| P24 ✅ | Médico | ¿Los códigos se sacan también de la **epicrisis**? | Solo se sacaron del ingreso, que es lo que pidió |
| P25 🟡 | Alejo | **Foto de Recepciones:** opción A, B o C (§4) | A, y C habilitada |

Siguen pendientes de docs/14 §1.6: indicadores de la base maestra (5) y lista de usuarios reales con su rol (6). El logo recibido (216 × 152 px) alcanza para todos los documentos.

**Error encontrado de paso.** La velocidad de crecimiento salía inflada cuando el control anterior no traía esa medida: dividía por los días desde ese control y no desde la última medición. Corregido en la maqueta y, el 31/12/2026, en el producto (`src/clinical-engine/series.ts`), donde también alcanzaba al peso.

## 6. Plan

| Paso | Qué | PED |
| :---: | :--- | :--- |
| 1 | Hoja de paro: correcciones de dosis, peso de trabajo y formato | 46, 47, 48 |
| 2 | Logo e institución | 49 |
| 3 | Indicaciones: textos y hoja con el formato del servicio | 50, 51 |
| 4 | Nutrición, pesquisas y texto del ingreso | 52, 53, 54 |
| 5 | Obstetricia y foto de Recepciones | 55, 56 |
| 6 | Validar la maqueta con el médico y cerrar §5 | |
| 7 | Producto (`src/`): PED-33 a 56 juntos | todos |

El orden sale del riesgo: primero lo que cambia dosis. El paso 7 lleva el motor puro con los mismos casos de prueba, las migraciones (vademécum, peso de trabajo), el rol de Obstetricia con permisos **en el servidor** y la auditoría. Tablero: [`odd/tasks/maqueta-respuestas-medico-diciembre.md`](../odd/tasks/maqueta-respuestas-medico-diciembre.md).
