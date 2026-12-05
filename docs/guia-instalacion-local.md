# Guía de instalación local

Cómo correr NeoSalud en una computadora (Windows, macOS o Linux) para verlo y probarlo con **datos ficticios**. La instalación en la VPS de HostGator se hace al final (etapa 7, [docs/10 §6.1](./10-diseno-implementacion.md)).

> ⚠️ Esta instalación es solo para pruebas. **No cargar datos de pacientes reales.**

---

## 1. Para ver y probar el sistema (sin programar)

### Qué hace falta

- **Docker Desktop** ([docker.com](https://www.docker.com/products/docker-desktop/)). En Windows, aceptar la instalación de WSL 2 si la pide. En Linux alcanza con Docker Engine y el complemento `docker compose`.
- **Git**, o descargar el repositorio como ZIP desde GitHub.
- Una **app de autenticación** en el teléfono (Google Authenticator, Microsoft Authenticator u otra).
- Unos 4 GB de RAM libres y 3 GB de disco.

### Pasos

1. Abrir Docker Desktop y esperar a que diga que está en marcha.
2. En una terminal (PowerShell en Windows, Terminal en macOS o Linux):

   ```bash
   git clone https://github.com/AlejoPalavecino/NeoSalud.git
   cd NeoSalud
   docker compose up --build
   ```

   La primera vez tarda unos minutos (descarga y compila). Está listo cuando aparece `Ready` en las líneas de `app-1`.

3. Abrir **http://localhost:3000** en el navegador.

Para apagarlo: `Ctrl + C` en la terminal (o `docker compose down`). Los datos quedan guardados para la próxima vez. Para borrar todo y empezar de cero: `docker compose down -v`.

### Usuarios de prueba

Contraseña de todos: **`NeoSalud.demo.2026`**

| Usuario | Rol | Qué puede hacer |
| :--- | :--- | :--- |
| `jefatura` | Jefatura de Neonatología | Todo, incluida la administración de usuarios |
| `planta` | Neonatología de planta | Carga, firma, importa y exporta |
| `guardia` | Guardia médica | Carga, firma e importa; no exporta la base |
| `residente` | Residencia | Carga; no firma |
| `enfermeria` | Enfermería | Carga e importa; no firma |
| `direccion` | Dirección · solo consulta | Consulta y estadísticas, sin modificar nada |
| `admin` | Administración TI | Solo usuarios y auditoría, sin datos clínicos |
| `nuevo` | Guardia médica | Para ver el **primer ingreso**: configura su propio 2FA y cambia la contraseña |

### Código de verificación (2FA)

El sistema pide siempre un segundo paso (decisión de seguridad, [ADR-005](./adr/ADR-005-vps-acceso-externo.md)). Para no configurarlo usuario por usuario, **todos los usuarios de prueba salvo `nuevo` comparten un código de demostración**. Se carga una sola vez en la app del teléfono escaneando este QR:

<img src="./img/2fa-demo-local.svg" alt="Código QR del 2FA de demostración local" width="220" />

Si no se puede escanear, cargar a mano la clave `NEOS ALUD DEMO LOCA LNOU SARE NPRO DUCC` (sin espacios), tipo «basada en el tiempo».

> Este código existe **solo en la instalación local con datos ficticios**. En producción cada persona configura el suyo y no hay usuarios de prueba.

### Qué se puede probar hoy (etapas 0 a 6)

La base local trae los **30 pacientes ficticios de la maqueta** (los mismos nombres y datos), así que se puede comparar pantalla por pantalla con la maqueta.

- **Ingreso al sistema**: usuario, contraseña y código del teléfono; bloqueo tras 5 intentos fallidos (15 minutos). Primer ingreso con `nuevo`: QR propio, códigos de recuperación y cambio de contraseña.
- **Inicio** («Mi guardia»): indicadores, bandeja de pendientes con su panel para completar o firmar sin salir, actividad reciente y mapa de cunas por nivel de cuidados (UCI, UTI 1, UTI 2, Cuidados especiales; cunas provisorias) con buscador y marca de aislamiento. Tocar una cuna abre al paciente; una cuna libre abre el ingreso rápido en ese nivel.
- **Ingreso**: ingreso rápido (solo el nombre es obligatorio) y lista de fichas por completar o firmar.
- **Paciente**: encabezado con los tres pasos (Ingreso, Internación, Egreso) «Cambiar nivel de cuidados» (fecha y motivo obligatorio, recorrido con escalada o descenso) e «Indicar aislamiento» (tipo, motivo y fecha; no cambia el nivel).
- **Ficha de ingreso** (paso 1): las 6 secciones, ramas que se abren y se descartan, calculadoras (Kaiser, Neocosur; Fenton, INTERGROWTH ≥ 33 semanas y CRIB II esperan datos oficiales), diagnósticos con SNOMED CT, borrador con aviso de desfasaje, **firma con contraseña y código del teléfono**, enmienda y PDF. Se guarda solo.
- **Configuración**: datos de la institución, incidencia del Kaiser, cunas por nivel de cuidados (a confirmar), financiadores y plantillas de indicaciones (usuario `jefatura`).
- **Hospitalización y epicrisis** y **Internación** (paso 2): lista de internados y egresados con preguntas sin responder, resumen con una tarjeta por sistema, pestañas con su avance («no aplica», «al alta»), las 7 cronologías (agregar, editar y eliminar registros; totales, días de soporte y DBP calculados; cobertura incompleta / completa al corte; avisos con «Ir al registro») y las tablas de evaluación nutricional y exámenes quincenales. Probar con la prematura extrema de la cohorte (24+2 semanas, 640 g).
- **Egreso** (paso 3): condición al egreso o fallecimiento, pesquisas, vacunas e indicaciones con guardado automático; la epicrisis se genera sola desde la internación, se edita a mano y avisa si quedó desfasada; antes de firmar muestra lo que falta y las variables sin responder con enlace al campo. Al firmarla con contraseña y código del teléfono el paciente pasa a Egresado (o Fallecido) y la cuna queda libre. Enmienda con motivo, versiones anteriores y PDF. Para probar un alta completa, hacer un ingreso rápido con nivel de cuidados y abrir su paso 3.
- **Estadísticas** (usuario `jefatura`, `planta` o `direccion`): filtros por período de ingreso, desenlace, edad gestacional, peso, nivel de cuidados, aislamiento, sexo y procedencia, con chips para quitarlos; pestañas Resumen, Población, Respiratorio, Infecciones, Nutrición, Morbilidad por EG y Pacientes. Cada tasa dice sobre cuántos bebés se calcula y separa «fuera de riesgo» de «dato pendiente». La cohorte se baja en CSV (sin nombres para `direccion`).
- **Exportar**: Excel Maestro con 7 hojas y vista previa de cada una, base maestra en CSV, CSV pseudonimizado, JSON completo y diccionario de datos. `direccion` solo baja lo que no identifica a los pacientes.
- **Importar datos** (usuario `guardia`, `planta`, `jefatura` o `enfermeria`): bajar la plantilla `.xlsx`, completarla con datos ficticios y subirla. Cada fila se valida; si la HC ya existe, sexo y fecha de nacimiento tienen que coincidir (si no, queda bloqueada). En la bandeja se aprueba o rechaza cada fila y recién al confirmar se crean los ingresos o se completan las fichas. Para probar una actualización: HC `HC-91355`, sexo `M`, nacimiento `22/11/2026` y una edad materna.
- **Administración** (usuario `jefatura` o `admin`): alta de usuarios con contraseña temporal, reinicio de contraseña y de 2FA, permisos por rol y bitácora de auditoría.
- El menú de cada rol, igual que en la maqueta, y la vista en el teléfono.

La maqueta completa sigue en `maqueta/` y en línea en https://alejopalavecino.github.io/NeoSalud/.

Para probar todo de forma ordenada y anotar lo que falta, seguir la [guía de pruebas (QA / QC)](./guia-pruebas-qa.md).

### Si algo falla

| Problema | Solución |
| :--- | :--- |
| «port is already allocated» | Otro programa usa el puerto 3000, 5432 o 3001. Cerrarlo, o cambiar el número de la izquierda en `docker-compose.yml` (por ejemplo `127.0.0.1:3005:3000` y abrir http://localhost:3005). |
| «Código incorrecto o vencido» | La hora del teléfono o de la computadora está desfasada. Activar la hora automática en ambos. |
| «Usuario bloqueado temporalmente» | Esperar 15 minutos, o empezar de cero con `docker compose down -v`. |
| Detrás del proxy de una red institucional, la compilación falla con errores de certificado | Pedir a sistemas el certificado del proxy y compilar con `docker build --secret id=ca,src=ruta/al/certificado.crt ...` (ver comentario en el `Dockerfile`). |

---

## 2. Para desarrollar

Requiere además **Node.js 22 o superior** y **pnpm** (`corepack enable`).

```bash
docker compose up -d db gotenberg      # solo base de datos y generador de PDF
cp .env.example .env                    # y completar NEOSALUD_SECRET_KEY (el comando está en el archivo)
pnpm install
pnpm db:migrate                         # aplica migraciones
pnpm db:generate                        # genera el cliente de base de datos
pnpm db:seed                            # usuarios de prueba
pnpm dev                                # http://localhost:3000 con recarga automática
```

Antes de cada commit: `pnpm check` (lint, reglas del motor, tipos, tests y formato). Recorridos en navegador: `pnpm build && pnpm e2e`. Convenciones en [`CLAUDE.md`](../CLAUDE.md).
