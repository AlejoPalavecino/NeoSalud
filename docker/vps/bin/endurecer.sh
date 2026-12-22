#!/usr/bin/env bash
# Prepara una VPS Ubuntu 24.04 recién instalada (docs/04 §2, docs/10 §6.1). Repetible.
#   sudo endurecer.sh <usuario administrador> <puerto SSH>
# Antes: el usuario existe, tiene sudo y ya entra con su clave SSH. Se deja abierta la sesión actual
# hasta comprobar el ingreso nuevo desde otra ventana.
set -euo pipefail
fallar() {
  echo "ERROR: $*" >&2
  exit 1
}
admin="${1:?uso: endurecer.sh <usuario administrador> <puerto SSH>}"
puerto="${2:?uso: endurecer.sh <usuario administrador> <puerto SSH>}"
dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

[ "$(id -u)" = 0 ] || fallar "correr con sudo"
grep -q 'VERSION_ID="24.04"' /etc/os-release || fallar "preparado para Ubuntu 24.04"
[[ "$puerto" =~ ^[0-9]{4,5}$ ]] || fallar "puerto inválido: $puerto"
if [ "$puerto" -le 1024 ] || [ "$puerto" -gt 65535 ]; then fallar "puerto entre 1025 y 65535"; fi
if [ "$admin" = root ] || ! id "$admin" >/dev/null 2>&1; then fallar "$admin no existe o es root"; fi
id -nG "$admin" | grep -qw sudo || fallar "$admin no está en el grupo sudo"
casa="$(getent passwd "$admin" | cut -d: -f6)"
# Sin esto, cerrar el ingreso con contraseña dejaría a todos afuera.
[ -s "$casa/.ssh/authorized_keys" ] || fallar "$admin no tiene clave en $casa/.ssh/authorized_keys"

echo "== Paquetes"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q ufw fail2ban unattended-upgrades age rclone curl git openssl docker.io docker-compose-v2
systemctl enable --now docker
timedatectl set-timezone America/Argentina/Buenos_Aires
printf 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\n' \
  >/etc/apt/apt.conf.d/20auto-upgrades

echo "== Usuario de despliegue (solo puede correr desplegar.sh)"
id despliegue >/dev/null 2>&1 || useradd --create-home --shell /bin/bash despliegue
install -d -m 700 -o despliegue -g despliegue /home/despliegue/.ssh
printf 'despliegue ALL=(root) NOPASSWD: /opt/neosalud/docker/vps/bin/desplegar.sh\n' >/etc/sudoers.d/neosalud.nuevo
chmod 440 /etc/sudoers.d/neosalud.nuevo
visudo -cqf /etc/sudoers.d/neosalud.nuevo || fallar "sudoers inválido"
mv /etc/sudoers.d/neosalud.nuevo /etc/sudoers.d/neosalud

echo "== SSH: solo con clave, sin root, puerto $puerto"
# «00-»: gana sobre los demás archivos (sshd usa el primer valor que encuentra).
cat >/etc/ssh/sshd_config.d/00-neosalud.conf <<CONF
Port $puerto
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
AllowUsers $admin despliegue
MaxAuthTries 3
X11Forwarding no
AllowTcpForwarding no
CONF
install -d -m 755 /run/sshd
sshd -t || {
  rm /etc/ssh/sshd_config.d/00-neosalud.conf
  fallar "configuración de SSH inválida; se quitó"
}
systemctl daemon-reload
systemctl restart ssh.socket 2>/dev/null || true
systemctl restart ssh
# El firewall se activa recién con SSH atendiendo en el puerto nuevo: si no, cerraría el único acceso.
for i in $(seq 10); do
  ss -ltnH "sport = :$puerto" | grep -q . && break
  [ "$i" -lt 10 ] || fallar "SSH no atiende en el puerto $puerto; el firewall no se tocó. Revisar: systemctl status ssh"
  sleep 1
done

echo "== Firewall"
ufw default deny incoming
ufw default allow outgoing
ufw allow "$puerto/tcp" comment SSH
ufw allow 80/tcp comment HTTP
ufw allow 443/tcp comment HTTPS
ufw --force enable

echo "== fail2ban y logs"
install -m 644 "$dir/fail2ban/filter.d/neosalud.conf" /etc/fail2ban/filter.d/neosalud.conf
[ -e /etc/fail2ban/jail.d/neosalud.local ] ||
  sed "s/PUERTO_SSH/$puerto/" "$dir/fail2ban/jail.d/neosalud.local.ejemplo" >/etc/fail2ban/jail.d/neosalud.local
systemctl enable fail2ban
systemctl restart fail2ban
install -d /etc/systemd/journald.conf.d
printf '[Journal]\nSystemMaxUse=1G\nMaxRetentionSec=90day\n' >/etc/systemd/journald.conf.d/neosalud.conf
systemctl restart systemd-journald

echo "== Backups programados"
install -m 644 "$dir"/systemd/*.service "$dir"/systemd/*.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now neosalud-backup.timer neosalud-prueba-restauracion.timer

echo
echo "LISTO. Sin cerrar esta sesión, probá desde otra ventana:  ssh -p $puerto $admin@<ip de la VPS>"
