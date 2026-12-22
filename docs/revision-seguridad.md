# Revisión de seguridad previa a producción

Hecha el 22/12/2026 sobre el código y la configuración de `docker/vps/`. Es una revisión interna, hecha con Claude Code, **no una auditoría independiente**: conviene pedir una antes o poco después de cargar datos reales, porque el sistema queda abierto a internet.

**Alcance:** ingreso y sesiones, permisos de acciones y rutas, base de datos, configuración, contenedores, backups y dependencias. **No incluye** una prueba de intrusión ni una revisión línea por línea del dominio clínico.

## Corregido en esta revisión

| # | Gravedad | Problema | Solución |
| :--- | :--- | :--- | :--- |
| 1 | **Alta** | Quien conocía una contraseña podía probar códigos 2FA sin límite: volver a entrar ponía los fallos en cero. | Los fallos se borran recién al completar el 2FA. |
| 2 | **Alta** | Los códigos probados al mismo tiempo no se contaban todos, y una sesión abierta antes del bloqueo podía completar el ingreso. | Los códigos se verifican de a uno y se controla el bloqueo. |
| 3 | Media | Insistir desde una IP bloqueada prolongaba el bloqueo sin fin. En el hospital, con una sola IP, dejaba afuera a todo el servicio. | Esos rechazos ya no cuentan. |
| 4 | Media | La IP podía falsearse con el encabezado `X-Real-IP`. | Solo se acepta la que informa el Caddy propio. |
| 5 | Media | La app usaba el dueño de la base: podía desactivar la protección de la bitácora. | Usuario restringido: no cambia tablas, ni modifica o borra la bitácora. |
| 6 | Media | Con una configuración incompleta, el servidor arrancaba igual, incluso con la clave de desarrollo. | En la VPS no arranca. |

Cada corrección tiene tests (`auth.test.ts`, `production.test.ts`, `env.test.ts`, `security-log.test.ts`).

## Verificado sin hallazgos

- Todas las Server Actions y rutas de la API exigen sesión, salvo las de salud, que no exponen datos (lo controla un test).
- Contraseñas con Argon2id, sesiones guardadas como hash, 2FA cifrado, CSP con nonce y cookies `HttpOnly`, `Secure` y `SameSite`.
- La base y el servicio de PDF no tienen puerto público ni salida a internet.
- Los CSV neutralizan fórmulas y las descargas no quedan en caché.

## Riesgos que quedan

| Riesgo | Situación | Propuesta |
| :--- | :--- | :--- |
| Un código 2FA sirve más de una vez durante su ventana de tiempo | Hace falta además la contraseña. Impedirlo obligaría a esperar un código nuevo para firmar justo después de entrar. | Evaluarlo con el servicio. |
| Se puede bloquear a un usuario errando su contraseña a propósito | Se libera a los 15 minutos. | Aceptar y vigilar en Auditoría. |
| Quien administra usuarios puede reiniciar la contraseña y el 2FA de otro y entrar en su lugar | Queda en auditoría y la persona lo nota, porque su clave deja de servir. | Limitar esas cuentas y revisar la auditoría cada mes. |
| Quien controle la VPS por completo puede alterar los datos | La cadena de hashes detecta cambios parciales, no una reescritura completa. | Los backups externos sin permiso de borrado permiten comparar. |
| Disco sin cifrar, si el plan de HostGator no lo permite | A confirmar al contratar. | Decisión del hospital. |
| Los intentos de ingreso (usuario e IP) se guardan sin vencimiento | Ocupan poco, pero son datos personales. | Definir cuánto se conservan. |
| El repositorio es público | No contiene datos de pacientes ni claves reales, pero sí el diseño del sistema. | Decidir si pasa a privado. |

### Dependencias (`pnpm audit --prod`, 22/12/2026)

Cuatro alertas, sin un camino de ataque conocido en NeoSalud. Volver a correrlo antes de salir a producción.

| Paquete | Gravedad | Por qué no nos afecta |
| :--- | :--- | :--- |
| `mysql2` y `effect` (vía Prisma) | Alta | Herramientas de línea de comandos: no están en la imagen de la app. No usamos MySQL. |
| `unzipper` (vía `exceljs`) | Alta | El problema es al extraer archivos al disco; la app lee las planillas en memoria. |
| `uuid` (vía `exceljs`) | Moderada | Afecta a funciones que no se usan. |
