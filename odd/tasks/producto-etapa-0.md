# Feature: Producto · Etapa 0 (fundaciones)

- **Spec:** #especificacion
- **Design:** #diseno-tecnico
- **Approval:** approved (ADR-004 y ADR-005 aprobados el 02/12/2026)

## Especificacion

Primera etapa del producto ([docs/10 §8](../../docs/10-diseno-implementacion.md)): dejar la base sobre la que se construyen las demás. Al terminar, con `docker compose up` en una computadora local, se entra con usuario, contraseña y 2FA; cada rol ve su menú; el login y las acciones quedan en auditoría.

Decisiones que aplican (docs/10 §9): una sola persona construye; VPS de HostGator en San Pablo, que se configura al final (etapa 7); mientras tanto todo corre en local; acceso desde internet con 2FA obligatorio para todos; firma dentro del sistema.

## Diseno tecnico

Un solo proyecto Next.js en la raíz del repositorio (docs/10 §2.1). `src/clinical-engine`, `src/clinical-schema` y `src/reference-data` no pueden importar React, Next ni Prisma (dependency-cruiser en CI). PostgreSQL con Prisma; tablas de identidad, sesiones y auditoría según docs/10 §3 y §5. La maqueta sigue en `maqueta/` y se sigue publicando en Pages.

## Seguimiento Git

Rama de trabajo de la sesión · un commit por tarea, con CI en verde.

## Tasks

### TASK-001 — Base del proyecto
- **State:** DONE
- **Depends on:** none
- **Owner:** orchestrator
- **Acceptance:** `pnpm install && pnpm lint && pnpm typecheck && pnpm test && pnpm build` pasan desde cero; la carpeta `src/` tiene la estructura de docs/10 §2.1; dependency-cruiser falla si `src/clinical-engine` importa `react`, `next` o `@prisma/client`; los colores y tipografías de la maqueta están como tokens de Tailwind; hay un workflow de CI que corre todo eso en cada push; `CLAUDE.md` describe convenciones y comandos.
- **Evidence:** 2026-12-02 · Next.js 16.4.6, React 19.3, TypeScript 6.0 estricto (`noUncheckedIndexedAccess`), Tailwind 4.3, Vitest 5.1, ESLint 9 (TypeScript 7 y ESLint 10 descartados: typescript-eslint todavía no los soporta). `pnpm check` en verde (lint, dependency-cruiser, tipos, 5 tests, formato) y `pnpm build` OK. Regla del motor probada con un archivo temporal en `src/clinical-engine` que importaba `react`, `next/server` y `node:fs`: 3 errores (`motor-puro` ×2, `motor-sin-node`). Primer código portado del motor: `num`, `fmtDate`, `fmtGa`, `fmtWeight` con tests. `pnpm start`: `/api/health` responde `{"status":"ok"}`, encabezado `X-Frame-Options: DENY`, sin `X-Powered-By`; captura con fondo crema, Lexend y Atkinson Hyperlegible servidas por la app (sin Google Fonts). CI en `.github/workflows/ci.yml` (Node 24): se verá en verde con el primer push.
- **Blocker:** none

### TASK-002 — Base de datos y Docker para desarrollo
- **State:** DONE
- **Depends on:** TASK-001
- **Owner:** orchestrator
- **Acceptance:** `docker compose up` levanta PostgreSQL y Gotenberg; esquema Prisma con `users`, `roles`, `sessions`, `audit_logs`, `login_attempts`; el usuario de la app no puede hacer `UPDATE` ni `DELETE` en `audit_logs` (probado); seed de dev con un usuario por rol; `NEOSALUD_ENV=prod` impide correr el seed demo.
- **Evidence:** 2026-12-02 · `docker compose up -d` levanta PostgreSQL 17 y Gotenberg 8 (`/health` → chromium up). Prisma 7.10 con adaptador `pg`; migración `inicial` con `users`, `sessions`, `recovery_codes`, `known_devices`, `login_attempts`, `audit_logs` (el rol vive como enum `Role`, no como tabla). `audit_logs` inmutable por trigger (UPDATE, DELETE y TRUNCATE rechazados incluso para el dueño de la tabla) y encadenada por hash; 5 tests de integración contra PostgreSQL real en `neosalud_test` (cadena íntegra, 3 bloqueos, rollback conjunto). Seed: 7 usuarios ficticios (uno por rol + «nuevo» sin 2FA), cada alta auditada; `NEOSALUD_ENV=prod pnpm exec tsx prisma/seed.ts` termina con código 1 y el mensaje de bloqueo. Regla «pantallas-sin-prisma» probada con un archivo temporal en `src/app` que importaba `@/generated/prisma`: error. CI con servicio PostgreSQL. Nota: el permiso de la app sin `UPDATE`/`DELETE` por usuario de base separado queda para la etapa 7 (VPS); el trigger ya lo garantiza.
- **Blocker:** none

### TASK-003 — Login, sesiones y 2FA obligatorio
- **State:** IN_PROGRESS
- **Depends on:** TASK-002
- **Owner:** orchestrator
- **Acceptance:** Login con Argon2id; cookie `HttpOnly; Secure; SameSite=Lax` con token guardado como hash; expiración por inactividad configurable y máximo de 12 h; el primer login obliga a configurar TOTP y entrega códigos de recuperación; sin 2FA no se accede a nada; bloqueo temporal tras intentos fallidos por usuario y por IP; aviso de dispositivo nuevo; listado y cierre de sesiones; todo en auditoría. Tests de integración contra PostgreSQL real.
- **Evidence:**
- **Blocker:** none

### TASK-004 — Permisos por rol y estructura de pantallas
- **State:** TODO
- **Depends on:** TASK-003
- **Owner:** orchestrator
- **Acceptance:** Matriz de docs/01 §4 en un solo módulo `access`; un test falla si alguna Server Action no llama a `access.require`; barra lateral y barra superior con el estilo de la maqueta; cada rol ve solo sus secciones; páginas vacías para las 9 secciones con estado «En construcción»; banner `PREPRODUCCIÓN · DATOS FICTICIOS` según ambiente; recorrido Playwright de login y menú por rol.
- **Evidence:**
- **Blocker:** none

### TASK-005 — Sistema completo corriendo en local con Docker
- **State:** TODO
- **Depends on:** TASK-004
- **Owner:** orchestrator
- **Acceptance:** Imagen Docker multi-etapa de la app; `docker compose up` en una computadora con Docker levanta app, PostgreSQL y Gotenberg, aplica migraciones en un contenedor de un solo uso antes de la app y carga el seed demo; se abre en `http://localhost:3000` y se entra con un usuario de prueba; guía de instalación local en `docs/` para Windows, macOS y Linux. La publicación en GHCR, Caddy, backups y la VPS de HostGator pasan a la etapa 7.
- **Evidence:**
- **Blocker:** none
