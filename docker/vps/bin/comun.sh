# shellcheck shell=bash
# Funciones compartidas por los scripts de la VPS. Se incluye con «source».
set -euo pipefail
umask 077

VPS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONF_DIR="${NEOSALUD_CONF_DIR:-/etc/neosalud}"
ENV_FILE="$CONF_DIR/neosalud.env"
# Clave age de la VPS: permite la prueba semanal. La de recuperación nunca se guarda acá.
# shellcheck disable=SC2034
CLAVE_VPS="$CONF_DIR/backup-vps.key"
# Versión en uso: la escribe desplegar.sh.
VERSION_FILE="$CONF_DIR/version"

decir() { printf '%s  %s\n' "$(date '+%F %T')" "$*"; }
fallar() {
  printf '%s  ERROR: %s\n' "$(date '+%F %T')" "$*" >&2
  exit 1
}

cargar_env() {
  [ -r "$ENV_FILE" ] || fallar "no se puede leer $ENV_FILE (¿falta sudo o preparar-env.sh?)"
  local modo
  modo="$(stat -c %a "$ENV_FILE")"
  [ "$modo" = 600 ] || fallar "$ENV_FILE tiene permisos $modo; corregir con: chmod 600 $ENV_FILE"
  set -a
  # shellcheck disable=SC1090
  . "$ENV_FILE"
  set +a
  NEOSALUD_TAG="${NEOSALUD_TAG:-$(cat "$VERSION_FILE" 2>/dev/null || true)}"
  export NEOSALUD_TAG
}

compose() { docker compose --project-directory "$VPS_DIR" -f "$VPS_DIR/compose.yml" "$@"; }

# Un solo despliegue, backup o restauración a la vez.
tomar_turno() {
  exec 9>"$CONF_DIR/turno.lock"
  flock -w 600 9 || fallar "hay otra tarea de NeoSalud en curso"
}

avisar() {
  [ -z "${1:-}" ] || curl -fsS -m 15 --retry 3 -o /dev/null "$1" || decir "no se pudo enviar el aviso externo"
}
