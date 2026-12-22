#!/usr/bin/env bash
# Ensayo completo de la VPS en una máquina descartable (CI o local), con datos ficticios: instala,
# entra por HTTPS, respalda, prueba la restauración, restaura y vuelve atrás ante una versión rota.
#
#   probar.sh <imagen> <commit de 40 caracteres>     (las imágenes ya compiladas en Docker)
#
# Usa el proyecto de Compose «neosalud-vps» y BORRA sus volúmenes: se niega a correr si ya existe.
set -euo pipefail
imagen="${1:?uso: probar.sh <imagen> <commit>}"
commit="${2:?uso: probar.sh <imagen> <commit>}"
vps="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
rota="$(printf 'f%.0s' {1..40})"
[ -z "$(docker volume ls -q --filter label=com.docker.compose.project=neosalud-vps)" ] || {
  echo "ya hay una instalación neosalud-vps en esta máquina: no se toca" >&2
  exit 1
}

T="$(mktemp -d)"
export NEOSALUD_CONF_DIR="$T/conf" NEOSALUD_SIN_PULL=1 NEOSALUD_LOG_DRIVER=json-file
export HTTP_PORT=18080 HTTPS_PORT=18443
limpiar() {
  local estado=$?
  if [ "$estado" != 0 ]; then dc logs --tail 40 app caddy migrate 2>/dev/null || true; fi
  dc --profile herramientas down -v --remove-orphans >/dev/null 2>&1 || true
  docker image rm "$imagen:$rota" "$imagen-migrate:$rota" >/dev/null 2>&1 || true
  rm -rf "$T"
  [ "$estado" = 0 ] && echo "ENSAYO COMPLETO" || echo "ENSAYO FALLIDO"
}
trap limpiar EXIT

paso() { printf '\n=== %s\n' "$*"; }
mal() {
  echo "FALLÓ: $*" >&2
  exit 1
}
dc() {
  (
    set -a
    # shellcheck disable=SC1091
    . "$T/conf/neosalud.env"
    export NEOSALUD_TAG="$commit"
    set +a
    docker compose --project-directory "$vps" -f "$vps/compose.yml" "$@"
  )
}
sql() { dc exec -T db psql -qtA -U neosalud -d neosalud -c "$1"; }
pedir() { curl -sS --noproxy '*' --cacert "$T/ca.crt" --resolve "neosalud.test:18443:127.0.0.1" "$@"; }

paso "Configuración nueva"
age-keygen -o "$T/recuperacion.key" 2>/dev/null
"$vps/bin/preparar-env.sh" prod neosalud.test internal "$(age-keygen -y "$T/recuperacion.key")"
mkdir -p "$T/externo"
sed -i -e "s|^NEOSALUD_IMAGE=.*|NEOSALUD_IMAGE=$imagen|" -e "s|^BACKUP_REMOTO=.*|BACKUP_REMOTO=$T/externo|" \
  -e "s|^BACKUP_DIR=.*|BACKUP_DIR=$T/local|" "$T/conf/neosalud.env"

paso "Primer despliegue"
"$vps/bin/desplegar.sh" "$commit"
[ "$(sql 'SELECT count(*) FROM users')" = 0 ] || mal "producción no arrancó limpia"
[ "$(sql 'SELECT count(*) FROM admissions')" = 0 ] || mal "producción tiene internaciones"

paso "Seeds demo bloqueados en prod"
if dc run --rm migrate pnpm exec tsx prisma/seed.ts; then mal "el seed demo corrió en prod"; fi

paso "Primer administrador"
dc run --rm migrate pnpm exec tsx scripts/crear-admin.ts sistemas "Persona Ficticia" >"$T/admin.txt"
grep -q 'Contraseña temporal' "$T/admin.txt" || mal "no se creó el administrador"

paso "HTTPS, encabezados y redirección"
dc cp caddy:/data/caddy/pki/authorities/local/root.crt "$T/ca.crt" >/dev/null 2>&1
pedir -D "$T/enc" -o /dev/null https://neosalud.test:18443/ingresar
for e in 'strict-transport-security: max-age=31536000' "content-security-policy: default-src 'self'" 'x-frame-options: DENY'; do
  grep -qi "$e" "$T/enc" || mal "falta el encabezado $e"
done
[ "$(grep -ci '^strict-transport-security' "$T/enc")" = 1 ] || mal "HSTS repetido"
[ "$(curl -s --noproxy '*' -o /dev/null -w '%{http_code}' -H 'Host: neosalud.test' http://127.0.0.1:18080/)" = 308 ] ||
  mal "HTTP no redirige a HTTPS"
if pedir --tls-max 1.2 -o /dev/null https://neosalud.test:18443/ 2>/dev/null; then mal "acepta TLS 1.2"; fi
[ "$(pedir https://neosalud.test:18443/api/health/base)" = '{"status":"ok"}' ] || mal "salud con base"

paso "Aislamiento"
if dc exec -T app wget -q -T 5 -O /dev/null https://example.com 2>/dev/null; then mal "la app sale a internet"; fi
[ -z "$(docker inspect -f '{{range $p, $c := .NetworkSettings.Ports}}{{if $c}}{{$p}}{{end}}{{end}}' neosalud-vps-db-1)" ] ||
  mal "la base está publicada"
[ "$(sql "SELECT count(*) FROM pg_stat_activity WHERE usename='neosalud_app'")" -gt 0 ] ||
  mal "la app no usa el usuario restringido"

paso "Backup diario y prueba de restauración"
"$vps/bin/respaldar.sh"
[ "$(find "$T/externo/diario" -name '*.age' | wc -l)" = 1 ] || mal "no hay copia externa"
[ "$(head -c 21 "$T"/externo/diario/*.age)" = age-encryption.org/v1 ] || mal "la copia externa no está cifrada"
"$vps/bin/probar-restauracion.sh"

paso "Restauración real con la clave de recuperación"
sql "INSERT INTO financiers (id, kind, name) VALUES (gen_random_uuid(), 'prueba', 'posterior al backup')"
echo RESTAURAR | "$vps/bin/restaurar.sh" "$(find "$T/externo/diario" -name '*.age')" "$T/recuperacion.key"
[ "$(sql "SELECT count(*) FROM financiers WHERE kind='prueba'")" = 0 ] || mal "no se restauró"
[ "$(sql 'SELECT count(*) FROM users')" = 1 ] || mal "se perdió el administrador"
[ "$(pedir https://neosalud.test:18443/api/health/base)" = '{"status":"ok"}' ] || mal "no responde tras restaurar"

paso "Una versión rota vuelve a la anterior"
docker tag "$imagen-migrate:$commit" "$imagen-migrate:$rota"
printf 'FROM %s\nCMD ["node","-e","process.exit(1)"]\n' "$imagen:$commit" | docker build -q -t "$imagen:$rota" - >/dev/null
if "$vps/bin/desplegar.sh" "$rota"; then mal "aceptó una versión rota"; fi
[ "$(cat "$T/conf/version")" = "$commit" ] || mal "quedó anotada la versión rota"
[ "$(pedir https://neosalud.test:18443/api/health/base)" = '{"status":"ok"}' ] || mal "no volvió la anterior"

paso "La clave de GitHub solo despliega"
if SSH_ORIGINAL_COMMAND='cat /etc/passwd' "$vps/bin/despliegue-ssh.sh" 2>/dev/null; then mal "aceptó otra orden"; fi
