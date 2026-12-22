#!/usr/bin/env bash
# Backup cifrado de la base, con copia fuera de la VPS (docs/04 §2).
#   respaldar.sh             diario; los domingos guarda además la copia semanal
#   respaldar.sh despliegue  antes de migrar: solo en la VPS, no exige destino externo
#
# La copia externa no se borra desde acá: la clave de rclone no debe tener permiso para borrar, y las
# reglas del bucket eliminan diario/ a los 30 días y semanal/ a los 84 (docs/guia-produccion.md).
# shellcheck source=comun.sh
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
tipo="${1:-diario}"
[[ "$tipo" =~ ^(diario|despliegue)$ ]] || fallar "tipo de backup inválido: $tipo"
cargar_env
# desplegar.sh ya tiene el turno tomado cuando llama a este script.
[ "$tipo" = despliegue ] || tomar_turno

[ -n "${BACKUP_AGE_RECIPIENTS:-}" ] || fallar "falta BACKUP_AGE_RECIPIENTS: no se guarda un backup sin cifrar"
destinos=()
IFS=, read -ra claves <<<"$BACKUP_AGE_RECIPIENTS"
for c in "${claves[@]}"; do destinos+=(-r "$c"); done
[ "${#claves[@]}" -ge 2 ] || fallar "hacen falta dos claves: la de la VPS y la de recuperación"

carpeta="$BACKUP_DIR/$tipo"
mkdir -p "$carpeta"
archivo="neosalud-$NEOSALUD_ENV-$(date -u +%Y%m%dT%H%M%SZ).dump.age"
parcial="$carpeta/.$archivo.parcial"
trap 'rm -f "$parcial"' EXIT

# El volcado se cifra al vuelo: nunca toca el disco en claro. pipefail corta si falla cualquiera.
compose exec -T db pg_dump -U neosalud -d neosalud -Fc --no-owner --no-acl |
  age "${destinos[@]}" -o "$parcial"
mv "$parcial" "$carpeta/$archivo"
decir "backup $tipo: $archivo ($(stat -c %s "$carpeta/$archivo") bytes)"

# Copia local: 7 días. El historial largo está afuera.
find "$carpeta" -maxdepth 1 -name 'neosalud-*.dump.age' -mtime +7 -delete

if [ "$tipo" = diario ]; then
  [ -n "${BACKUP_REMOTO:-}" ] || fallar "falta BACKUP_REMOTO: el backup quedó solo en la VPS"
  rclone copyto --immutable "$carpeta/$archivo" "$BACKUP_REMOTO/diario/$archivo"
  if [ "$(date +%u)" = 7 ]; then
    rclone copyto --immutable "$carpeta/$archivo" "$BACKUP_REMOTO/semanal/$archivo"
  fi
  decir "copia externa lista"
  avisar "${AVISO_BACKUP_URL:-}"
fi
