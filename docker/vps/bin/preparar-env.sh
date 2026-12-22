#!/usr/bin/env bash
# Crea /etc/neosalud/neosalud.env con claves nuevas y la clave de backups de la VPS.
# No pisa nada: si ya existe, termina sin tocarla.
#   sudo preparar-env.sh <preprod|prod> <dominio> <correo> <clave pública age de recuperación>
# shellcheck source=comun.sh
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"

[ $# -eq 4 ] || fallar "uso: preparar-env.sh <preprod|prod> <dominio> <correo> <age1… de recuperación>"
[[ "$1" =~ ^(preprod|prod)$ ]] || fallar "el ambiente es preprod o prod"
[[ "$2" =~ ^[a-z0-9.-]+$ ]] || fallar "dominio inválido: $2"
[[ "$3" =~ ^[A-Za-z0-9@._+-]+$ ]] || fallar "correo inválido: $3"
[[ "$4" =~ ^age1[a-z0-9]{58}$ ]] || fallar "la clave de recuperación debe ser la PÚBLICA (empieza con age1)"
[ ! -e "$ENV_FILE" ] || fallar "$ENV_FILE ya existe; no se modifica"

install -d -m 700 "$CONF_DIR"
[ -e "$CLAVE_VPS" ] || age-keygen -o "$CLAVE_VPS" 2>/dev/null
publica_vps="$(age-keygen -y "$CLAVE_VPS")"
[ "$publica_vps" != "$4" ] || fallar "la clave de recuperación tiene que ser distinta de la de la VPS"

al_azar() { openssl rand -hex 24; }
sed -e "s|^NEOSALUD_ENV=.*|NEOSALUD_ENV=$1|" \
  -e "s|^NEOSALUD_DOMINIO=.*|NEOSALUD_DOMINIO=$2|" \
  -e "s|^NEOSALUD_TLS=.*|NEOSALUD_TLS=$3|" \
  -e "s|^NEOSALUD_SECRET_KEY=.*|NEOSALUD_SECRET_KEY=$(openssl rand -base64 32)|" \
  -e "s|^DB_OWNER_PASSWORD=.*|DB_OWNER_PASSWORD=$(al_azar)|" \
  -e "s|^DB_APP_PASSWORD=.*|DB_APP_PASSWORD=$(al_azar)|" \
  -e "s|^BACKUP_AGE_RECIPIENTS=.*|BACKUP_AGE_RECIPIENTS=$publica_vps,$4|" \
  "$VPS_DIR/neosalud.env.ejemplo" >"$ENV_FILE.nuevo"
mv "$ENV_FILE.nuevo" "$ENV_FILE"
decir "creado $ENV_FILE. Falta completar BACKUP_REMOTO y los avisos."
decir "Guardá una copia de NEOSALUD_SECRET_KEY fuera de la VPS, junto con la clave de recuperación."
