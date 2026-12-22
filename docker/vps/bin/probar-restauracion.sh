#!/usr/bin/env bash
# Prueba semanal (docs/10 §5): baja el último backup EXTERNO, lo restaura en un PostgreSQL descartable
# y controla usuarios, bitácora y firmas. No toca la base en uso.
# shellcheck source=comun.sh
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
cargar_env
[ -n "${BACKUP_REMOTO:-}" ] || fallar "falta BACKUP_REMOTO"

max_horas="${BACKUP_MAX_HORAS:-30}"
nombre="neosalud-prueba-$$"
trabajo="$(mktemp -d)"
limpiar() {
  docker rm -fv "$nombre" >/dev/null 2>&1 || true
  docker network rm "$nombre" >/dev/null 2>&1 || true
  rm -rf "$trabajo"
}
trap limpiar EXIT

ultimo="$(rclone lsf --files-only "$BACKUP_REMOTO/diario" | grep -E '^neosalud-.*\.dump\.age$' | sort | tail -n 1)" ||
  fallar "no hay backups en $BACKUP_REMOTO/diario"
sello="$(sed -E 's/.*-([0-9]{8})T([0-9]{2})([0-9]{2})([0-9]{2})Z.*/\1 \2:\3:\4/' <<<"$ultimo")"
horas=$((($(date +%s) - $(date -u -d "$sello" +%s)) / 3600))
[ "$horas" -le "$max_horas" ] || fallar "el último backup externo tiene $horas horas (máximo $max_horas): $ultimo"

rclone copyto "$BACKUP_REMOTO/diario/$ultimo" "$trabajo/backup.age"
# Red sin salida y datos en memoria: la copia descifrada no llega al disco ni sale de la VPS.
docker network create --internal "$nombre" >/dev/null
docker run -d --name "$nombre" --network "$nombre" --tmpfs /var/lib/postgresql/data \
  -e POSTGRES_USER=neosalud -e POSTGRES_DB=neosalud -e POSTGRES_HOST_AUTH_METHOD=trust \
  postgres:17-alpine >/dev/null
for i in $(seq 60); do
  # Por TCP: el servidor temporal de la inicialización solo atiende por socket.
  docker exec "$nombre" pg_isready -q -h 127.0.0.1 -U neosalud -d neosalud && break
  [ "$i" -lt 60 ] || fallar "el PostgreSQL de prueba no arrancó"
  sleep 1
done

age -d -i "$CLAVE_VPS" "$trabajo/backup.age" |
  docker exec -i "$nombre" pg_restore -U neosalud -d neosalud --no-owner --no-acl --exit-on-error
docker run --rm --network "$nombre" -e DATABASE_URL="postgresql://neosalud@$nombre:5432/neosalud" \
  "$NEOSALUD_IMAGE-migrate:$NEOSALUD_TAG" pnpm exec tsx scripts/verificar-base.ts

decir "RESTAURACIÓN VERIFICADA: $ultimo ($horas h de antigüedad)"
avisar "${AVISO_RESTAURACION_URL:-}"
