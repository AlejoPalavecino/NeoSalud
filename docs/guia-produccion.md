# Guía de puesta en producción (etapa 7)

Paso a paso para instalar NeoSalud en la VPS y operarlo. Diseño en [docs/10 §5 y §6](./10-diseno-implementacion.md) y [ADR-005](./adr/ADR-005-vps-acceso-externo.md). Todo lo que se instala está en [`docker/vps/`](../docker/vps/).

> ⚠️ **No cargar datos reales** hasta completar el [checklist final](#8-checklist-antes-de-cargar-datos-reales), que incluye la conformidad del hospital con alojar los datos en Brasil.

## 1. Qué hay que conseguir antes

| Qué | Detalle |
| :--- | :--- |
| **VPS** | HostGator San Pablo, **Ubuntu 24.04 limpio** (sin cPanel), 2 vCPU y 8 GB de RAM. Una para `prod` y otra, más chica, para `preprod`: cada ambiente ocupa una VPS entera. |
| **Cifrado del disco** | Preguntar a HostGator si el plan permite cifrar el volumen (LUKS). Si no, los backups igual salen cifrados, pero la base queda en claro en el disco del proveedor: el hospital tiene que saberlo y aceptarlo. |
| **Dominio** | Registros **A** hacia la IP de cada VPS (`neosalud.…` y `preprod.neosalud.…`). **Sin registro AAAA** (IPv6): el límite de intentos por IP dejaría de distinguir a los visitantes. |
| **Backups externos** | Un bucket fuera de HostGator (por ejemplo, Backblaze B2). |
| **Aviso de fallas** | Una cuenta en un servicio tipo healthchecks.io, que manda un correo si un backup **no** se hizo, y un monitor que consulte `https://<dominio>/api/health/base`. |
| **IP pública del hospital** | Para que fail2ban nunca la bloquee. Todas las computadoras salen por la misma. |

## 2. Claves que no pueden perderse

En una computadora de confianza, **no en la VPS**:

```bash
age-keygen -o neosalud-recuperacion.key
```

- Muestra una clave **pública** (`age1…`), que se usa en el paso 3. El archivo es la clave **privada**.
- Guardar el archivo en **dos lugares fuera de la VPS** (por ejemplo, un pendrive en la caja fuerte del servicio y un gestor de contraseñas).
- Si se pierde la VPS y también esta clave, **los backups no se pueden abrir**.
- Junto con ella se guarda `NEOSALUD_SECRET_KEY` (se genera en el paso 3). Si se pierde, los datos clínicos se recuperan, pero todos tienen que configurar otra vez el 2FA y cambian los seudónimos de las exportaciones.

## 3. Instalar la VPS

Como `root`, crear el usuario administrador y copiarle la clave SSH propia (reemplazar `sistemas`):

```bash
adduser sistemas && usermod -aG sudo sistemas && rsync -a --chown=sistemas:sistemas ~/.ssh /home/sistemas
```

Comprobar que se entra con `ssh sistemas@<ip>`. Con ese usuario, bajar el proyecto. La carpeta tiene que ser de `root`:

```bash
sudo git clone https://github.com/AlejoPalavecino/NeoSalud.git /opt/neosalud
```

Endurecer el servidor (firewall, SSH solo con clave en otro puerto, fail2ban, actualizaciones automáticas, backups programados):

```bash
sudo /opt/neosalud/docker/vps/bin/endurecer.sh sistemas 2222
```

**Sin cerrar la sesión**, probar desde otra ventana el ingreso por el puerto nuevo. Después, agregar la IP del hospital en `ignoreip`:

```bash
sudo nano /etc/fail2ban/jail.d/neosalud.local
```

```bash
sudo systemctl restart fail2ban
```

Crear la configuración con claves nuevas:

```bash
sudo /opt/neosalud/docker/vps/bin/preparar-env.sh prod neosalud.ejemplo.com.ar sistemas@ejemplo.com.ar age1CLAVE_PUBLICA_DE_RECUPERACION
```

### Backups externos

1. En el bucket, crear reglas de vencimiento: `diario/` a los **30 días** y `semanal/` a los **84 días**.
2. Crear una clave de acceso **sin permiso para borrar** (en B2: `listBuckets,listFiles,readFiles,writeFiles`). Así, quien entre a la VPS no puede destruir el historial.
3. Configurar rclone como root y completar `BACKUP_REMOTO` (por ejemplo `b2:neosalud-backups/prod`) y los dos `AVISO_…_URL`:

```bash
sudo rclone config
```

```bash
sudo nano /etc/neosalud/neosalud.env
```

### Preproducción

Los usuarios y el 2FA de demostración están publicados en el repositorio. Por eso `desplegar.sh` se niega a instalar `preprod` sin una clave extra: copiar `docker/vps/caddy/extra/preprod.caddy.ejemplo` como `preprod.caddy` y completarla. En `prod` no va.

## 4. Conectar GitHub

El workflow [`desplegar.yml`](../.github/workflows/desplegar.yml) publica las imágenes cada vez que el CI de `main` queda en verde. El despliegue está **apagado** hasta configurarlo:

1. Generar un par de claves SSH para cada VPS. La pública va en `/home/despliegue/.ssh/authorized_keys` (dueño `despliegue`, permisos 600), en una sola línea que empieza así:

   ```text
   command="/opt/neosalud/docker/vps/bin/despliegue-ssh.sh",restrict ssh-ed25519 AAAA…
   ```

   Con eso, la clave solo sirve para desplegar un commit: no abre una consola.
2. En GitHub → Settings → Environments, crear `preprod` y `prod`. En **`prod`, activar «Required reviewers»**: es la aprobación manual de cada pase.
3. En cada ambiente cargar los secretos `SSH_CLAVE` y `SSH_KNOWN_HOSTS` (salida de `ssh-keyscan -p 2222 <ip>`, comparada con la huella que se ve en la VPS) y las variables `SSH_HOST` y `SSH_PUERTO`.
4. En las variables **del repositorio**, crear `DESPLIEGUE_PREPROD` = `si` y, cuando corresponda, `DESPLIEGUE_PROD` = `si`.
5. Si los paquetes de GHCR quedan privados, en la VPS hacer `sudo docker login ghcr.io` con un token que solo lea paquetes.

## 5. Primer arranque

Desplegar una versión ya publicada (el commit completo, de 40 caracteres):

```bash
sudo /opt/neosalud/docker/vps/bin/desplegar.sh COMMIT
```

Producción arranca vacía. Crear el primer administrador (solo funciona si no hay ningún usuario). Muestra la contraseña temporal **una sola vez**:

```bash
sudo bash -c 'source /opt/neosalud/docker/vps/bin/comun.sh; cargar_env; compose run --rm migrate pnpm exec tsx scripts/crear-admin.ts sistemas "Nombre y apellido"'
```

Después, probar el circuito de backups completo y leer el resultado:

```bash
sudo systemctl start neosalud-backup && sudo systemctl start neosalud-prueba-restauracion && journalctl -u neosalud-backup -u neosalud-prueba-restauracion -n 40
```

Tiene que terminar en **«RESTAURACIÓN VERIFICADA»**.

## 6. Operación

| Tarea | Cómo |
| :--- | :--- |
| **Volver a una versión anterior** | `desplegar.sh` con el commit anterior. Las migraciones no se deshacen: si la versión vieja no entiende la base nueva, hay que restaurar el backup previo, que queda en `/var/backups/neosalud/despliegue/`. |
| **Ver logs** | `sudo journalctl CONTAINER_NAME=neosalud-vps-app-1 -n 100` |
| **Ver IPs bloqueadas** | `sudo fail2ban-client status neosalud` |
| **Desbloquear una IP** | `sudo fail2ban-client set neosalud unbanip <ip>` |
| **Cambios en `docker/vps/`** | `sudo git -C /opt/neosalud pull` y volver a desplegar. Los despliegues automáticos cambian la app, no estos archivos. |
| **Alguien perdió el teléfono** | Administración → reiniciar 2FA (queda en auditoría). |
| **Cada mes** | Reiniciar la VPS si lo piden las actualizaciones, revisar el espacio en disco y borrar imágenes viejas con `sudo docker image prune -a`. |

### Restaurar un backup

Bajar el archivo del bucket (o usar uno de `/var/backups/neosalud/`) y correr:

```bash
sudo /opt/neosalud/docker/vps/bin/restaurar.sh archivo.dump.age
```

- Pide escribir `RESTAURAR`. Primero restaura en una base aparte: si el archivo está dañado, no cambia nada.
- **Lo cargado después del backup deja de verse.** La base anterior se conserva con el nombre `neosalud_antes_<fecha>`, por si hay que rescatar algo.
- Cierra todas las sesiones.

**Si se perdió la VPS:** instalar una nueva (paso 3), poner la `NEOSALUD_SECRET_KEY` guardada en `neosalud.env`, desplegar y restaurar indicando la clave de recuperación como segundo dato: `restaurar.sh archivo.dump.age neosalud-recuperacion.key`. Al terminar, borrar esa clave de la VPS.

## 7. Qué está probado y qué no

`docker/vps/pruebas/probar.sh` corre en cada CI y ensaya: instalación limpia, HTTPS, aislamiento de la base, backup cifrado, prueba de restauración, restauración con la clave de recuperación y vuelta atrás ante una versión rota.

**Solo se puede probar en la VPS real:** el certificado de Let's Encrypt, el bucket externo y sus permisos, el despliegue desde GitHub y los avisos por correo.

## 8. Checklist antes de cargar datos reales

| ✔ | Qué | Responsable |
| :--- | :--- | :--- |
| [ ] | Conformidad escrita del hospital con alojar los datos en Brasil | Hospital |
| [ ] | Cifrado del disco resuelto, o riesgo aceptado por escrito | Hospital |
| [ ] | HTTPS con certificado válido en el dominio definitivo | Sistemas |
| [ ] | «RESTAURACIÓN VERIFICADA» desde el bucket externo | Sistemas |
| [ ] | Restauración ensayada con la **clave de recuperación** | Sistemas |
| [ ] | Clave de recuperación y `NEOSALUD_SECRET_KEY` guardadas en dos lugares fuera de la VPS | Sistemas y jefatura |
| [ ] | Aviso por correo comprobado: detener un backup y ver que llega | Sistemas |
| [ ] | IP del hospital en `ignoreip` | Sistemas |
| [ ] | [Revisión de seguridad](./revision-seguridad.md) leída, con los riesgos pendientes aceptados | Jefatura |
| [ ] | Incidencia local de sepsis precoz y textos «A confirmar» cargados en Configuración | Jefatura |
| [ ] | Usuarios reales, cada uno con su 2FA. Nadie comparte usuario | Jefatura |
| [ ] | [Plan de contingencia](./plan-contingencia.md) aprobado, impreso y ensayado una vez | Servicio |
| [ ] | Capacitación por rol hecha en `preprod` | Servicio |
