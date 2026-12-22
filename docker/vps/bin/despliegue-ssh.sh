#!/usr/bin/env bash
# Única orden que puede correr la clave SSH de GitHub Actions (command= en authorized_keys): recibe un
# commit y lo despliega. Cualquier otra cosa se rechaza, así esa clave no sirve para abrir una consola.
set -euo pipefail
commit="${SSH_ORIGINAL_COMMAND:-}"
[[ "$commit" =~ ^[0-9a-f]{40}$ ]] || {
  echo "orden rechazada" >&2
  exit 1
}
exec sudo -n /opt/neosalud/docker/vps/bin/desplegar.sh "$commit"
