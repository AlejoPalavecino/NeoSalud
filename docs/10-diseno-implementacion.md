# 10 · Diseño de implementación del producto

- **Fecha:** 2026-12-02 · **Estado:** propuesta, con las decisiones del 02/12/2026 incorporadas (ver §9)
- **Parte de:** [ADR-001](./adr/ADR-001-arquitectura-vps-sin-ia.md), [ADR-002](./adr/ADR-002-backend-ts-prisma-vs-python.md), [ADR-003](./adr/ADR-003-ambientes-y-estrategia-datos.md) (aprobados) y la maqueta validada con el médico ([docs/09](./09-plan-observaciones-ingreso.md)).
- **Nuevas decisiones:** [ADR-004](./adr/ADR-004-modelo-datos-esquema-declarativo.md) (cómo se guarda la ficha clínica) y [ADR-005](./adr/ADR-005-vps-acceso-externo.md) (VPS en HostGator, San Pablo, con acceso desde internet).

Este documento no cambia el stack aprobado. Lo baja a algo construible: cómo se organiza el código, cómo se guardan los datos, cómo se pasa de la maqueta al producto y en qué orden se construye.

---

## 0. Qué nos enseñó la maqueta y cambia el diseño

| Hallazgo en la maqueta | Consecuencia para el producto |
| :--- | :--- |
| La ficha de ingreso tiene **~210 campos** en 6 secciones, con ramas `showIf` anidadas, y cambió todas las semanas con la devolución del médico. | La ficha se define en un **esquema declarativo** (como `maqueta/schema.js`), no a mano en cada pantalla ni como 210 columnas. Ver §3 y ADR-004. |
| Las 7 cronologías (`maqueta/timelines.js`) también son declarativas: campos, columnas, normalización, avisos. | Mismo enfoque: un esquema por tipo de evento y un solo componente de cronología. |
| El motor (`maqueta/engine.js`) ya es puro y se prueba en Node (Kaiser contra 40 casos de la página oficial). | Se porta casi directo a TypeScript como paquete aislado, con esos casos como tests. |
| Fenton, Intergrowth y CRIB II son **aproximados** en la maqueta. | Antes de producción hay que cargar coeficientes oficiales y validarlos con casos (§7, etapa 1). No es solo «portar». |
| Neocosur no tiene fórmula pública: se registra el resultado de la página oficial. | Se mantiene así. Sin fórmula inventada. |
| La maqueta simula importar **PDF/Word** «con reglas de texto fijas». | **Decidido:** queda fuera. Sin IA, extraer datos de texto libre es frágil. Se importa solo **Excel (`.xlsx`) con la plantilla oficial**. |
| `app.js` tiene 4.100 líneas de render de HTML con estado en `localStorage`. | No se porta: se reescribe en React. Lo que se reutiliza es el esquema, el motor, los textos y los estilos. |

---

## 1. Stack concreto

Se mantiene lo aprobado. Se suman las piezas que faltaban definir.

| Capa | Elección | Por qué |
| :--- | :--- | :--- |
| Runtime | **Node.js 24 LTS** | LTS vigente; es el que ya usa el workflow de Pages. |
| Gestor de paquetes | **pnpm**, un solo paquete | Lo construye una sola persona: un solo `package.json` es más simple. La separación del motor se controla por carpetas y con dependency-cruiser. |
| Web + API | **Next.js (App Router) + React + TypeScript estricto** | Aprobado (ADR-002). |
| Mutaciones | **Server Actions** para formularios; **Route Handlers** solo para descargas (PDF, Excel, CSV) e importación de archivos | Un solo camino para validar, autorizar y auditar. |
| Formularios | **React Hook Form + Zod**, con un renderizador propio que lee el esquema declarativo | El esquema genera el formulario, la validación Zod y el diccionario de datos. |
| UI | **Tailwind CSS 4 + shadcn/ui (Radix)** | Aprobado. Los colores y tamaños de `maqueta/styles.css` pasan a tokens del tema. |
| Base de datos | **PostgreSQL 17** (≥ 16, ADR-001) | Aprobado. |
| ORM | **Prisma** | Aprobado (ADR-002). Los datos JSONB se tipan con Zod al leer y escribir (ADR-004). |
| Sesiones | **Implementación propia** siguiendo la guía de Lucia: tabla `sessions`, token aleatorio guardado como hash SHA-256, cookie `HttpOnly; Secure; SameSite=Lax` | Son ~300 líneas auditables. Necesitamos de todas formas timeout por inactividad, RBAC propio y auditoría de cada login. Alternativa si se prefiere una librería: Better Auth. |
| Contraseñas / 2FA | **Argon2id** (`@node-rs/argon2`) · **TOTP** (`otplib`) | Aprobado. |
| PDF | **Gotenberg** (contenedor con Chromium que convierte HTML en PDF), en la red interna | Saca Chromium de la imagen de la app (más chica y más segura) y da PDF idénticos en todos los ambientes. El HTML del PDF se arma con los mismos componentes React. |
| Excel | **ExcelJS** | Importación solo `.xlsx`. Las exportaciones CSV y JSON no necesitan librería. |
| Tareas en segundo plano | **Ninguna al inicio** | Un servicio genera cientos de pacientes por año: exportar o importar es cuestión de segundos. Si hiciera falta, `pg-boss` (cola sobre PostgreSQL, sin Redis). |
| Logs | **pino** a la salida estándar, rotados por Docker | **Nunca** se escriben datos de pacientes en logs. Sin servicios de monitoreo externos que reciban datos clínicos. |
| Tests | **Vitest** (motor, esquema, servicios con PostgreSQL real) + **Playwright** (recorridos) | Aprobado. |
| Calidad | ESLint + Prettier + `tsc --noEmit` + **dependency-cruiser** | dependency-cruiser hace fallar el CI si el motor importa React, Next o Prisma. Sin otra persona que revise el código, el CI es la red de seguridad. |
| CI/CD | **GitHub Actions** → imagen en **GHCR** → despliegue por SSH en la VPS | Ver §6. |
| Proxy | **Caddy** | Aprobado. HTTPS automático. |

---

## 2. Arquitectura del código

### 2.1 Repositorio

Un solo proyecto Next.js. El motor y el esquema viven en carpetas propias que no pueden depender del resto.

```text
NeoSalud/
├── src/
│   ├── app/                      # Rutas (ver docs/02 §1), Server Actions, Route Handlers
│   ├── components/               # UI: sistema de diseño + componentes clínicos
│   ├── server/                   # Módulos de dominio (ver 2.2). Solo corre en el servidor
│   ├── clinical-engine/          # Motor puro: Fenton, Intergrowth, Kaiser, CRIB II, DBP,
│   │                             # resúmenes por sistema, borradores, desfasaje, tasas
│   ├── clinical-schema/          # Esquema declarativo de ficha, cronologías y egreso;
│   │                             # genera Zod, poda de ramas, diccionario de datos
│   └── reference-data/           # Coeficientes oficiales (Fenton, Intergrowth, CRIB II),
│                                 # CIE-10, SNOMED CT, catálogos iniciales
├── prisma/                       # schema.prisma, migraciones, seeds (dev/test/preprod)
├── tests/                        # Vitest + Playwright
├── docker/                       # Dockerfile, Caddyfile, compose por ambiente, backups
├── maqueta/                      # Se conserva para validar secciones nuevas con el médico
├── CLAUDE.md                     # Convenciones del proyecto para trabajar con Claude Code
└── docs/
```

**Reglas de dependencia** (las verifica el CI):

```mermaid
flowchart LR
    UI["app + components"] --> Server["server · módulos"]
    UI --> Engine["clinical-engine"]
    UI --> Schema["clinical-schema"]
    Server --> Engine
    Server --> Schema
    Server --> Prisma[("Prisma / PostgreSQL")]
    Engine --> Schema
    Engine --> Ref["reference-data"]
```

- `clinical-engine` y `clinical-schema` **no importan** nada de React, Next ni Prisma. Corren igual en el navegador (cálculo instantáneo mientras se carga) y en el servidor (cálculo definitivo que se guarda).
- Las pantallas **no tocan Prisma**: siempre pasan por un módulo de `server/`.
- Si más adelante se suma gente o se reutiliza el motor en otro sistema, estas carpetas se pueden pasar a paquetes separados sin reescribir código.

### 2.2 Módulos del servidor

Cada módulo expone funciones de dominio (`crearPaciente`, `guardarSeccion`, `validarDocumento`…). Cada una hace, en este orden y dentro de una transacción: **autorizar → validar con Zod → podar ramas cerradas → guardar con control de versión → escribir auditoría**.

| Módulo | Responsabilidad | Secciones (docs/02) |
| :--- | :--- | :--- |
| `auth` | Login, sesiones, timeout por inactividad, TOTP, cambio de contraseña | — |
| `access` | Matriz de permisos por rol (docs/01 §4) en una sola tabla en código: `can(usuario, acción, recurso)` | Todas |
| `audit` | Escritura de la bitácora (solo inserción) y consultas | 9 |
| `census` | Pacientes, internaciones, ID `NEO-AAAA-NNNNNN`, estados, sectores, camas, pases | 1, 2 |
| `admission` | Ficha de ingreso por secciones, calculadoras guardadas, diagnósticos | 3 |
| `hospitalization` | Eventos de las cronologías, cobertura, campos por sistema, crecimiento seriado | 4 |
| `discharge` | Datos de egreso | 5 |
| `documents` | Borradores de ingreso y epicrisis, desfasaje, validación (firma), enmiendas, PDF | 3, 5 |
| `imports` | Plantilla `.xlsx`, lotes, barrera de 3 identificadores, bandeja de revisión | 6 |
| `stats` | Filtros + tasas con tricotomía (el cálculo vive en el motor) | 7 |
| `exports` | Excel Maestro, CSV pseudonimizado, JSON, diccionario | 8 |
| `admin` | Usuarios, catálogos, plantillas de indicaciones, parámetros institucionales | 9 |

### 2.3 Un guardado, de punta a punta

```mermaid
sequenceDiagram
    participant M as Médica (navegador)
    participant F as Formulario (esquema + motor)
    participant A as Server Action
    participant DB as PostgreSQL
    M->>F: Cambia «Reanimación» a No
    F->>F: Oculta la rama y recalcula Kaiser / CRIB II al instante
    M->>A: Guardar sección «Recepción» (datos + versión 7)
    A->>A: Sesión vigente y permiso «editar ingreso»
    A->>A: Zod del esquema + poda de ramas cerradas (no se confía en el navegador)
    A->>DB: UPDATE … WHERE version = 7 (dentro de una transacción)
    alt Otra persona guardó antes (versión 8)
        A-->>M: Conflicto: muestra qué campos cambió la otra persona
    else OK
        A->>DB: Recalcula derivados con el motor y los guarda
        A->>DB: Inserta auditoría: campos cambiados y ramas descartadas
        A->>DB: Marca desfasados los borradores que usaban esos campos
        A-->>M: Guardado (versión 8)
    end
```

---

## 3. Modelo de datos

Decisión completa y alternativas en [ADR-004](./adr/ADR-004-modelo-datos-esquema-declarativo.md). Resumen:

- **Relacional** para lo que identifica, ordena, filtra o relaciona: pacientes, internaciones, sectores, usuarios, documentos, catálogos, lotes de importación, auditoría.
- **JSONB validado por el esquema** para el contenido de la ficha, que cambia seguido. Cada sección se guarda por separado con su versión. El esquema vive en `clinical-schema` y tiene número de versión; cada registro guarda con qué versión se cargó.
- **Columnas «promovidas»**: los pocos datos que se usan para filtrar o en el padrón (EG, peso al nacer, sexo, fechas, sector, condición de egreso) se copian a columnas normales en el mismo guardado, con índice.

```mermaid
erDiagram
    patients ||--o{ admissions : "tiene"
    admissions ||--o{ record_sections : "ficha por secciones"
    admissions ||--o{ clinical_events : "cronologías"
    admissions ||--o{ sector_stays : "pases"
    admissions ||--o{ clinical_documents : "ingreso / epicrisis"
    admissions ||--o{ admission_diagnoses : "diagnósticos"
    clinical_documents ||--o| clinical_documents : "enmienda a"
    import_batches ||--o{ import_rows : "filas"
    users ||--o{ audit_logs : "acciones"

    patients {
        uuid id
        text hc
        text sex
        date birth_date
        text mother_dni
    }
    admissions {
        uuid id
        text code "NEO-2026-000123"
        text status
        uuid current_sector_id
        int ga_weeks "promovida"
        int ga_days "promovida"
        int birth_weight_g "promovida"
        date admit_date
        date discharge_date
        text discharge_condition
    }
    record_sections {
        uuid admission_id
        text section "identificacion, parto, recepcion, egreso…"
        jsonb data
        jsonb derived "Fenton, Kaiser, CRIB II calculados"
        int schema_version
        int version "control optimista"
    }
    clinical_events {
        uuid id
        uuid admission_id
        text kind "resp, nutr, iaas, cateter, transfusion, rop, cirugia, crecimiento"
        int day_of_life
        timestamptz occurred_at
        jsonb data
        int version
    }
    clinical_documents {
        uuid id
        text kind "ingreso, epicrisis"
        text status "borrador, validado, enmendado"
        jsonb source_snapshot "para el desfasaje"
        text body
        uuid validated_by
        text content_sha256
        text pdf_key
    }
    audit_logs {
        bigint id
        uuid user_id
        text action
        text entity
        jsonb diff
        timestamptz at
    }
```

**Protecciones en la base** (no solo en el código):

- `audit_logs`: el usuario de la app no tiene permiso de `UPDATE` ni `DELETE`. Opcional: cada fila guarda el hash de la anterior para detectar alteraciones.
- `clinical_documents` validados: un *trigger* impide modificarlos. Una corrección es una fila nueva (`enmendado`) que apunta a la anterior, con motivo (docs/01 §4).
- El correlativo `NEO-AAAA-NNNNNN` sale de una tabla de contadores por año con bloqueo de fila: no hay saltos por concurrencia.
- Los catálogos (CIE-10, SNOMED CT, financiadores, gérmenes, antibióticos, plantillas de indicaciones) son tablas con `activo` en lugar de borrado, para que los registros viejos sigan mostrando su valor.

**Estadísticas:** se filtra en SQL con las columnas promovidas y el cálculo de tasas (tricotomía *Dato / No aplica / Sin dato*, días-dispositivo) lo hace el motor en TypeScript, igual que en la maqueta. Así una tasa se calcula con el mismo código que se testea. Con el volumen de un servicio (cientos de internaciones por año) esto responde en menos de un segundo durante muchos años.

---

## 4. El esquema declarativo, en el centro

`packages/clinical-schema` es la evolución de `maqueta/schema.js` y `maqueta/timelines.js`, tipada en TypeScript. De **una sola definición** salen:

1. El **formulario** (un renderizador recorre secciones y campos, y aplica `showIf`).
2. La **validación Zod** (tipos, rangos, obligatoriedad según la rama).
3. La **poda de ramas cerradas** en el servidor, con la lista de lo descartado para auditar.
4. El **diccionario de datos** versionado (Excel y JSON, docs/02 §2.8) y las columnas del Excel Maestro.
5. Las **plantillas de importación** Excel/CSV.
6. Las **etiquetas** que usan los borradores (`fieldText`, `schemaPairs` de la maqueta).

Agregar o cambiar una variable es entonces: editar el esquema, subir `schema_version`, y si cambia el significado de un dato existente, escribir una **migración de datos** en TypeScript (como la función de migración de la maqueta, docs/09 §11.2). No hace falta migración de la base para agregar un campo.

Ejemplo de cómo queda un campo:

```ts
field("resuscitation", { label: "¿Requirió reanimación?", type: "yesno", core: true }),
field("surfactantDR", {
  label: "Surfactante en sala de partos", type: "yesno",
  showIf: { key: "resuscitation", eq: "Sí" },
}),
```

---

## 5. Seguridad

Lo exigido en docs/01 y docs/04 §2, más estos detalles de implementación. Como el sistema **se usa desde internet** (también desde fuera del hospital), el login es la única puerta y se refuerza ([ADR-005](./adr/ADR-005-vps-acceso-externo.md)).

| Tema | Cómo |
| :--- | :--- |
| Autorización | Toda función de `server/` llama a `access.require(...)` antes de hacer algo. Un test recorre todas las Server Actions y falla si alguna no lo hace. |
| **2FA obligatorio** | **Todos los usuarios** usan un segundo factor (TOTP con una app como Google Authenticator), no solo Jefatura y Admin. Al activarlo se entregan códigos de recuperación de un solo uso. Si alguien pierde el teléfono, el Admin le reinicia el 2FA y queda en auditoría. |
| Sesión | Expira a los 20–30 min sin actividad (configurable) y a las 12 h como máximo. Cierre de sesión en todas las PC desde Administración. Cada usuario ve sus sesiones abiertas (dispositivo, IP, fecha) y puede cerrarlas. |
| Aviso de acceso | Login desde un dispositivo nuevo → aviso al usuario y registro en auditoría. |
| Login | Límite de intentos por usuario y por IP; bloqueo temporal; todo intento queda en auditoría. Además `fail2ban` en la VPS lee los intentos fallidos y bloquea IPs a nivel de firewall. |
| CSRF | Server Actions verifican el origen; las cookies son `SameSite=Lax`. |
| Encabezados | CSP estricta, `HSTS`, `X-Frame-Options: DENY`, sin recursos de terceros (fuentes y scripts servidos por la app). |
| Datos en logs | Prohibidos. Los errores se registran con ID de entidad, nunca con nombre, DNI o HC. |
| Base | Solo en la red interna de Docker. Dos usuarios: uno para migraciones y otro, con menos permisos, para la app. |
| Validación (firma) | Validar un ingreso o una epicrisis es una **firma dentro del sistema**: se pide de nuevo la contraseña y el código 2FA, y se guardan usuario, matrícula, fecha y hora, y el hash SHA-256 del texto validado. El PDF muestra esos datos y el hash. No se usa firma digital con certificado (decisión del 02/12/2026). |
| Backups | `pg_dump` diario cifrado con `age` antes de salir de la VPS (docs/04 §2), y **prueba de restauración automática semanal** en un contenedor descartable. Los backups del panel del proveedor son un extra, no reemplazan a estos. |
| Exportaciones | Cada descarga queda en auditoría con usuario, filtros y tipo (identificada o pseudonimizada). |

---

## 6. Ambientes y despliegue

Siguen los 4 ambientes de ADR-003. Concretamente:

```mermaid
flowchart LR
    PR["Pull request"] -->|lint · tipos · Vitest · Playwright con PostgreSQL efímero| CI["CI (test)"]
    CI -->|merge a main| IMG["Imagen Docker en GHCR\n(etiquetada con el commit)"]
    IMG -->|automático| PRE["preprod\n(banner DATOS FICTICIOS, seed demo)"]
    PRE -->|aprobación manual en GitHub| PROD["prod\n(sin seeds, solo catálogos)"]
```

- **La misma imagen** pasa de preprod a prod; solo cambian las variables de entorno.
- En cada despliegue corre primero `prisma migrate deploy` (contenedor de un solo uso) y después la app. Si la migración falla, la app anterior sigue corriendo.
- `NEOSALUD_ENV=prod` bloquea los seeds demo y muestra un error si alguien intenta correrlos.
- **Dev local:** `docker compose up` levanta PostgreSQL y Gotenberg; la app corre con `pnpm dev`. Seed con la cohorte de 30 pacientes de la maqueta (`maqueta/cohort.js`, `maqueta/data.js`).
- **Recomendado:** preprod y prod en **VPS separadas**. Si al principio se comparte una VPS, como mínimo bases, volúmenes, redes y secretos separados (docs/04 §5).

### 6.1 VPS en HostGator (al final)

Decisión del 02/12/2026: VPS comercial de **HostGator** en **San Pablo** (detalle en [ADR-005](./adr/ADR-005-vps-acceso-externo.md)).

| Tema | Propuesta |
| :--- | :--- |
| Plan | VPS KVM con **al menos 2 vCPU y 8 GB de RAM** para prod (PostgreSQL + app + Gotenberg + Caddy entran con margen). Preprod puede ir en un plan más chico. |
| Ubicación | **San Pablo (Brasil)**, la más cercana. Antes de cargar datos reales, el hospital da su conformidad con alojar los datos en Brasil. |
| Sistema | Ubuntu 24.04 LTS limpio, sin paneles ni plantillas preinstaladas (cPanel, etc.). Hace falta acceso root por SSH para instalar Docker. |
| Firewall | Firewall del panel del proveedor (si lo ofrece) **y** `UFW` en la VPS: solo 80, 443 y SSH. SSH solo con clave, en un puerto no estándar. |
| Disco | Cifrado del volumen de datos (LUKS) o, si el plan no lo permite, cifrado de los backups y de los PDF guardados. A revisar al contratar. |
| Backups externos | Fuera de HostGator (por ejemplo, Backblaze B2 u otro almacenamiento S3), para no depender de un solo proveedor. |
| Dominio | Subdominios `neosalud.<dominio>` (prod) y `preprod.neosalud.<dominio>`, con HTTPS de Let's Encrypt por Caddy. |

---

## 7. Qué se reutiliza de la maqueta

| De la maqueta | Al producto | Trabajo |
| :--- | :--- | :--- |
| `engine.js` | `packages/clinical-engine` | Pasar a TypeScript, función por función, con tests. Kaiser ya tiene casos (`maqueta/tests/kaiser-casos.json`). |
| Fenton / Intergrowth aproximados | `packages/reference-data` | **Trabajo nuevo:** cargar coeficientes oficiales y validar contra las calculadoras oficiales en 24, 32 y 40 semanas (docs/09 §11.4). |
| CRIB II aditivo | `packages/reference-data` | **Trabajo nuevo:** tabla publicada (Parry 2003), con combinaciones válidas de EG, peso y sexo. |
| `schema.js`, `timelines.js` | `packages/clinical-schema` | Tipar y separar render de definición. |
| Generadores de borrador y desfasaje | `clinical-engine` | Portar; los textos esperados de la maqueta sirven de tests. |
| `data.js` (catálogos, 39 diagnósticos con SNOMED) | Seeds de catálogos | Catálogo completo: CIE-10 y edición en español de SNOMED CT (licencia a gestionar, docs/09 §8). |
| `cohort.js` (30 pacientes ficticios) | Seed de dev y preprod | Directo. |
| `styles.css` | Tema de Tailwind | Tokens de color, tipografía, alturas (40 px), subgrid. |
| `app.js` | — | Se reescribe en React. Sirve de especificación de comportamiento. |

La maqueta **sigue viva** para mostrarle al médico secciones nuevas antes de construirlas. Una vez que una sección está en el producto, la maqueta de esa sección se congela.

---

## 8. Etapas

Cada etapa termina en algo que se puede **correr y probar en una computadora local** (`docker compose up`, con datos ficticios). La VPS se prepara recién en la etapa 7 (decisión del 02/12/2026). Ninguna etapa sube a producción con datos reales hasta cerrarla.

**Contraste con la maqueta:** `maqueta/` se conserva en el repositorio como documentación viva. Cada etapa se da por cerrada cuando sus recorridos y funciones coinciden con los de la maqueta; las diferencias se anotan en la tarea con su motivo.

| # | Etapa | Contenido | Se termina cuando |
| :---: | :--- | :--- | :--- |
| 0 | **Fundaciones** | Proyecto, CI, Docker Compose local, Prisma inicial, login + sesiones + 2FA + roles, auditoría, esqueleto de navegación con el estilo de la maqueta | Con `docker compose up` en una computadora se entra con usuario, contraseña y 2FA; cada rol ve su menú; el login queda auditado |
| 1 | **Motor y esquema** | `clinical-engine` y `clinical-schema` en TypeScript, coeficientes oficiales de Fenton, Intergrowth y CRIB II | Tests contra casos oficiales en verde (Kaiser 40 casos, Fenton e Intergrowth en extremos, CRIB II contra la tabla) |
| 2 | **Padrón y censo** | Alta rápida, ID correlativo, estados, sectores y camas, pases, Inicio con KPIs y alertas | Recorrido 1 de docs/02 en el producto |
| 3 | **Ficha de ingreso** | Formulario por esquema, guardado por sección con conflictos, calculadoras, diagnósticos CIE-10 + SNOMED, borrador, desfasaje, validación, PDF, plantillas de indicaciones | Recorrido 2 de docs/02 en el producto, con PDF firmado |
| 4 | **Hospitalización** | 7 cronologías, cobertura, campos por sistema, crecimiento seriado, resúmenes calculados (DBP, días de soporte, días-catéter, peor ROP) | Recorrido 3 de docs/02 |
| 5 | **Egreso y epicrisis** | Datos de egreso, epicrisis generada, validación, enmiendas, PDF | Recorrido 4 de docs/02 |
| 6 | **Estadísticas, exportación e importación** | Tasas con tricotomía y filtros, Excel Maestro, CSV pseudonimizado, JSON, diccionario; importación de Excel (`.xlsx`) con 3 identificadores y bandeja | Recorridos 5 y 6 de docs/02 |
| 7 | **Puesta en producción en la VPS** | Imagen publicada, Caddy, preprod y prod en la VPS de HostGator (San Pablo), endurecimiento, backups con restauración probada, revisión de seguridad, usuarios reales, capacitación, plan de contingencia (qué hacer si el sistema no está disponible en guardia) | Checklist de docs/04 §2 cumplido y firmado por el servicio |

**El piloto es el MVP completo** (decisión del 02/12/2026): todo lo proyectado en docs/02 es el recorte de un proyecto más grande, así que sale a producción junto, al cerrar la etapa 7. Mientras tanto, cada etapa se le muestra al médico corriendo en local con datos ficticios, igual que se hizo con la maqueta.

**Con una sola persona construyendo:** se trabaja de a una etapa por vez, en ramas cortas que se integran a `main` apenas pasan el CI. Cada etapa tiene su archivo de tareas en `odd/tasks/` con criterios de aceptación y evidencia, como los cortes de la maqueta.

---

## 9. Decisiones del 02/12/2026

| Tema | Decisión | Qué cambia en el diseño |
| :--- | :--- | :--- |
| Alojamiento | VPS comercial de **HostGator**, centro de datos de **San Pablo**. Se pone en marcha **al final**; hasta entonces todo corre en local | §6.1, §8 y ADR-005. |
| Firma | **Validación dentro del sistema** (sin firma digital con certificado) | §5: se pide contraseña + 2FA al validar y se guarda el hash del documento. |
| Piloto | **Todo el MVP proyectado** (docs/02), no solo el Ingreso | §8: producción recién al cerrar la etapa 7. |
| Acceso | **Desde internet**, también desde fuera del hospital | §5: 2FA obligatorio para todos, `fail2ban`, aviso de dispositivo nuevo, gestión de sesiones. Cambia docs/04 §2, donde el 2FA era opcional. |
| Importación | **Solo Excel (`.xlsx`)** con plantilla oficial; ni PDF/Word ni CSV | §0, §1 y etapa 6. La exportación sigue incluyendo CSV. |
| Equipo | **Una sola persona** | §1 y §2.1: un solo paquete en lugar de varios; CI como red de seguridad; `CLAUDE.md` con las convenciones. |

**Queda pendiente:** la conformidad del hospital con alojar los datos en Brasil, antes de cargar datos reales.

## 10. Qué sigue

1. ~~Aprobar ADR-004 y ADR-005.~~ Aprobados el 02/12/2026.
2. Abrir la etapa 0 con su archivo de tareas en `odd/tasks/`, igual que los cortes de la maqueta.
