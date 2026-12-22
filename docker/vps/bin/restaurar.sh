#!/usr/bin/env bash
# Recuperación real: reemplaza la base en uso por la de un backup.
#   sudo restaurar.sh <archivo.dump.age> [clave age]     (sin clave usa la de la VPS)
# La base anterior no se borra: queda como «neosalud_antes_<fecha>».
# shellcheck source=comun.sh
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
archivo="${1:?uso: restaurar.sh <archivo.dump.age> [clave age]}"
clave="${2:-$CLAVE_VPS}"
[ -r "$archivo" ] || fallar "no se puede leer $archivo"
[ -r "$clave" ] || fallar "no se puede leer la clave $clave"
cargar_env
[ -n "$NEOSALUD_TAG" ] || fallar "no hay versión instalada: corré antes desplegar.sh"

echo "Se va a reemplazar la base de «$NEOSALUD_ENV» por: $(basename "$archivo")"
echo "Lo cargado después de ese backup deja de verse en el sistema."
read -rp "Escribí RESTAURAR para seguir: " ok
[ "$ok" = RESTAURAR ] || fallar "cancelado, no se cambió nada"
tomar_turno

sql() { compose exec -T db psql -qtA -v ON_ERROR_STOP=1 -U neosalud -d "$1" -c "$2"; }
nueva="neosalud_nueva_$(date +%Y%m%d%H%M%S)"
anterior="neosalud_antes_$(date +%Y%m%d%H%M%S)"

compose up -d --wait db
decir "restaurando en una base aparte…"
sql postgres "CREATE DATABASE $nueva"
if ! age -d -i "$clave" "$archivo" |
  compose exec -T db pg_restore -U neosalud -d "$nueva" --no-owner --no-acl --exit-on-error; then
  sql postgres "DROP DATABASE $nueva"
  fallar "el backup no se pudo restaurar; la base en uso no cambió"
fi

decir "cambiando la base (el sistema se detiene un momento)…"
compose stop caddy app
sql postgres "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'neosalud'" >/dev/null
sql postgres "ALTER DATABASE neosalud RENAME TO $anterior"
sql postgres "ALTER DATABASE $nueva RENAME TO neosalud"
# Vuelve a dar los permisos del usuario de la app y aplica migraciones posteriores al backup.
compose run --rm migrate
compose run --rm migrate pnpm exec tsx scripts/verificar-base.ts
# Las sesiones del backup son viejas: todos vuelven a ingresar.
sql neosalud 'DELETE FROM sessions'
compose up -d --wait app caddy
decir "RESTAURADO. La base anterior quedó como $anterior."
