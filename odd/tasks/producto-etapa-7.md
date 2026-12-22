# Feature: Producto · Etapa 7 (puesta en producción)

- **Spec:** docs/10-diseno-implementacion.md §5, §6 y §8; docs/04-arquitectura-y-ambientes.md §2; ADR-005
- **Design:** #diseno-tecnico
- **Approval:** approved (22/12/2026, «Preparar la etapa 7»): lo que no depende del hospital ni de contratar la VPS

## Diseno tecnico

- **`docker/vps/`:** Compose, Caddy, scripts, timers de systemd y fail2ban. Un ambiente por VPS.
- **Dos usuarios de base:** las migraciones usan el dueño y la app `neosalud_app` (`src/server/db/app-role.ts`). Borra solo en las tablas de `DELETABLE_TABLES`; un test falla si el código borra en otra.
- **Dos claves de backup:** la de la VPS permite la prueba semanal automática; la de recuperación se guarda afuera. El cifrado protege frente al proveedor de almacenamiento, no frente a quien ya controla la VPS.
- **Retención externa por reglas del bucket:** la clave de la VPS no puede borrar.
- **Solo IPv4 publicado:** con IPv6, Docker reemplaza la IP del visitante y el límite por IP no distingue.
- **Publicación en GHCR con reintento:** la primera subida de un paquete nuevo se rechaza mientras se crea (visto el 22/12/2026 al integrar).
- **Despliegue desde GitHub apagado** hasta definir `DESPLIEGUE_PREPROD` y `DESPLIEGUE_PROD`.

## Tasks

### TASK-001 — Revisión de seguridad y refuerzo del ingreso
- **State:** DONE
- **Acceptance:** Hallazgos altos y medios corregidos, con tests que fallaban antes; riesgos restantes documentados.
- **Evidence:** docs/revision-seguridad.md. Los tests de los hallazgos 1, 2 y 3 fallaron con el código anterior y pasan con el nuevo.
- **Blocker:** none

### TASK-002 — Despliegue, backups y restauración ensayados
- **State:** DONE
- **Acceptance:** Instalación limpia por HTTPS, backup cifrado con copia externa, restauración verificada y vuelta atrás, en una máquina descartable.
- **Evidence:** 22/12/2026, contenedor Linux con Docker 29.
  - `docker/vps/pruebas/probar.sh`: «ENSAYO COMPLETO». Destino externo simulado con una carpeta.
  - `endurecer.sh` en Ubuntu 24.04 con systemd: entra solo con clave por el puerto nuevo; rechaza contraseña y root; la clave de despliegue no abre consola. El primer ensayo mostró que el firewall se activaba antes de comprobar SSH y podía cerrar el único acceso: se invirtió el orden.
  - fail2ban de punta a punta (contenedor → journald → `DOCKER-USER`): bloquea la IP; una línea parecida metida en otro mensaje no bloquea.
  - Recorridos E2E contra la imagen con `NEOSALUD_ENV=preprod`, usuario restringido y disco de solo lectura: 39 de 39, PDF incluido. `pnpm check` (662 tests) y `pnpm build` en verde.
- **Blocker:** none

### TASK-003 — Documentación de producción
- **State:** DONE
- **Acceptance:** Guía de instalación y operación, y borrador del plan de contingencia.
- **Evidence:** docs/guia-produccion.md y docs/plan-contingencia.md. Falta que el servicio apruebe el plan.
- **Blocker:** none

### TASK-004 — Instalar preprod y prod en la VPS
- **State:** BLOCKED
- **Acceptance:** Checklist de docs/guia-produccion.md §8 completo y firmado por el servicio.
- **Evidence:** —
- **Blocker:** contratar la VPS, el dominio y el almacenamiento externo; conformidad del hospital con alojar los datos en Brasil

### TASK-005 — Usuarios reales y capacitación
- **State:** BLOCKED
- **Acceptance:** Cada persona entra con su usuario y 2FA; capacitación por rol en preprod.
- **Evidence:** —
- **Blocker:** TASK-004 y lista de usuarios del servicio
