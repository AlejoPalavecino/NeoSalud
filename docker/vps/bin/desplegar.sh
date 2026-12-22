#!/usr/bin/env bash
# Despliega una versión ya publicada (docs/10 §6):  desplegar.sh <commit de 40 caracteres>
#   1. baja las imágenes   2. respalda la base   3. migra   4. cambia la app   5. controla
# Si la migración falla, la app anterior sigue corriendo. Si la nueva no responde, vuelve la anterior.
# shellcheck source=comun.sh
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
nueva="${1:-}"
[[ "$nueva" =~ ^[0-9a-f]{40}$ ]] || fallar "uso: desplegar.sh <commit completo de 40 caracteres>"
cargar_env
tomar_turno
anterior="$(cat "$VERSION_FILE" 2>/dev/null || true)"

if [ "$NEOSALUD_ENV" = preprod ] && ! ls "$VPS_DIR"/caddy/extra/*.caddy >/dev/null 2>&1; then
  fallar "preprod usa claves de demostración públicas: falta caddy/extra/preprod.caddy (ver el .ejemplo)"
fi

export NEOSALUD_TAG="$nueva"
decir "desplegando $nueva en $NEOSALUD_ENV (anterior: ${anterior:-ninguna})"
[ -n "${NEOSALUD_SIN_PULL:-}" ] || compose --profile herramientas pull -q

compose up -d --wait db gotenberg
if [ -n "$anterior" ]; then "$VPS_DIR/bin/respaldar.sh" despliegue; fi

compose run --rm migrate || fallar "falló la migración; sigue corriendo la versión anterior"

sana() {
  compose up -d --wait --wait-timeout 90 app &&
    compose exec -T app wget -qO /dev/null http://127.0.0.1:3000/api/health/base &&
    compose up -d --wait --wait-timeout 60 caddy
}
# Un cambio de Caddyfile no recrea el contenedor: se recarga más abajo sin cortar el servicio.
if ! sana; then
  compose logs --tail 30 app >&2 || true
  [ -n "$anterior" ] || fallar "la versión $nueva no responde y no hay una anterior"
  decir "la versión nueva no responde: vuelvo a $anterior"
  export NEOSALUD_TAG="$anterior"
  sana || fallar "tampoco responde la versión anterior: seguir docs/guia-produccion.md §6"
  fallar "se volvió a $anterior. Las migraciones de $nueva quedaron aplicadas."
fi

printf '%s\n' "$nueva" >"$VERSION_FILE"
compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile >/dev/null 2>&1 || decir "Caddy no recargó: revisar el Caddyfile"
decir "DESPLEGADO $nueva"
