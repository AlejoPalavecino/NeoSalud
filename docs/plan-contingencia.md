# Plan de contingencia: qué hacer si NeoSalud no funciona

> **Borrador para que lo apruebe el servicio.** Los puntos marcados «A definir» los decide Jefatura. Una vez aprobado, **imprimirlo** y dejarlo en la guardia: si el sistema está caído, no se puede leer desde ahí.

## En la guardia

**La atención no espera al sistema.** Si NeoSalud no responde, se registra en papel y se carga después.

1. **¿Es solo esta computadora?** Probar en otra, o con el teléfono usando datos móviles.
   - Si anda con datos móviles, el problema es la red del hospital. Avisar a Sistemas del hospital.
   - Si no anda en ningún lado, avisar al responsable de NeoSalud.
2. **¿Es solo mi usuario?** «Usuario bloqueado» se libera solo a los 15 minutos. Si se perdió el teléfono, sirve un código de recuperación o que Administración reinicie el 2FA. **No usar el usuario de otra persona.**
3. **Pasar a papel** si no vuelve en **15 minutos** *(A definir)*. Anotar la hora de inicio.
4. En cada hoja: nombre, HC, **fecha y hora real** de cada dato, y firma con aclaración y matrícula.

| Contacto | Nombre y teléfono |
| :--- | :--- |
| Responsable de NeoSalud | *A definir* |
| Reemplazo | *A definir* |
| Sistemas del hospital | *A definir* |

## Carpeta de contingencia

Tiene que estar en la guardia, siempre completa *(A definir: quién la controla y cada cuánto)*:

- Este plan impreso.
- Planillas en blanco: recepción, ingreso, evolución e indicaciones *(las provee el servicio)*.
- Último listado de internados. El sistema no lo imprime solo: hay que decidir si alguien imprime los resúmenes de internación en cada pase de guardia.

## Cuando vuelve

1. El responsable avisa que se puede usar y **hasta qué hora hay datos**. Si hubo que restaurar un backup, puede faltar lo cargado **desde la madrugada anterior** (hasta 24 h).
2. Comparar los internados del sistema con los reales, uno por uno.
3. Cargar lo registrado en papel con su **fecha y hora real**, no la de carga. Lo que no se registró queda «Sin responder»: no se completa de memoria.
4. Un documento que se había firmado y no aparece se vuelve a generar y a firmar.
5. Archivar el papel en la historia clínica: es el registro original de ese período.
6. Anotar qué pasó, cuánto duró y qué hay que mejorar.

## Para el responsable técnico

| Situación | Qué hacer |
| :--- | :--- |
| No responde y la VPS está encendida | `sudo docker ps` y logs ([guía de producción §6](./guia-produccion.md#6-operación)) |
| Falló después de actualizar | Volver a la versión anterior |
| Datos dañados o borrados | Restaurar un backup |
| VPS perdida o inaccesible | VPS nueva y restaurar con la clave de recuperación |
| **Sospecha de acceso indebido** | Detener el acceso (`sudo docker stop neosalud-vps-caddy-1`), **no borrar nada**, avisar a Jefatura y conservar logs y auditoría. El hospital define si corresponde notificar. |

## Decisiones pendientes

- ¿A los cuántos minutos se pasa a papel?
- **¿Es aceptable perder hasta 24 horas de carga en el peor caso?** Es lo que implica un backup diario. Hacerlo cada 6 horas lo reduce y solo cambia una línea del timer.
- ¿Quién es responsable fuera de horario? Hoy lo mantiene una sola persona.
