# ADR-005 · VPS comercial (HostGator, San Pablo) con acceso desde internet protegido por 2FA obligatorio

- **Estado:** Aprobado (02/12/2026) · proveedor cambiado a HostGator el 02/12/2026
- **Fecha:** 2026-12-02
- **Requisitos afectados:** RNF Seguridad, RNF Privacidad y Respaldos
- **Precisa:** [ADR-001](./ADR-001-arquitectura-vps-sin-ia.md) (dónde corre la VPS) y docs/04 §2 (el 2FA era opcional y se recomendaba restringir por IP o VPN)
- **Contexto ampliado:** [docs/10 §5, §6.1 y §9](../10-diseno-implementacion.md)

---

## Contexto

El 02/12/2026 se decidió:

- Alojar NeoSalud en una **VPS comercial**. Primero se eligió Hostinger; el mismo día se cambió a **HostGator, centro de datos de San Pablo (Brasil)**, por cercanía.
- La puesta en marcha en la VPS se hace **al final**: hasta entonces el sistema se construye y se prueba en forma local (docs/10 §8).
- Permitir el **acceso desde fuera del hospital** (por ejemplo, médicos desde su casa), sin restringirlo a la red del hospital ni a una VPN.

Con acceso abierto, la pantalla de login es la única barrera entre internet y datos de salud. El proveedor elegido no tiene centro de datos en Argentina: los datos quedan en Brasil.

## Alternativas para el acceso

| Alternativa | Ventajas | Desventajas |
| :--- | :--- | :--- |
| 1. Solo desde la IP del hospital | Superficie de ataque mínima. | No cumple el requisito de acceso desde afuera. |
| 2. VPN (WireGuard / Tailscale) para todos | Muy seguro. | Hay que instalar y mantener la VPN en cada PC y teléfono; difícil en PC compartidas de guardia. |
| **3. Abierto a internet con 2FA obligatorio y defensas en el login (elegida)** | Funciona desde cualquier navegador; costo de soporte bajo. | Depende de que el login esté bien hecho: obliga a 2FA para todos y a vigilar intentos. |

## Decisión

1. **HostGator, VPS** con Ubuntu 24.04 LTS limpio (o la versión LTS que ofrezca), acceso root por SSH y Docker; al menos 2 vCPU y 8 GB de RAM para prod.
2. **Centro de datos: San Pablo (Brasil)**, el más cercano. Antes de cargar datos reales, el hospital debe dar su conformidad con que los datos se alojen en Brasil (normativa argentina de datos personales sobre transferencia internacional).
3. **Acceso abierto** por HTTPS, con:
   - 2FA (TOTP) **obligatorio para todos los usuarios**, con códigos de recuperación;
   - límite de intentos por usuario y por IP, y `fail2ban` sobre los intentos fallidos;
   - aviso al usuario y auditoría ante un login desde un dispositivo nuevo;
   - listado y cierre de sesiones abiertas.
4. **Defensa en capas en la VPS:** firewall del panel del proveedor (si lo ofrece) + `UFW` (solo 80, 443 y SSH), SSH solo con clave, PostgreSQL sin puerto público.
5. **Backups propios cifrados fuera del proveedor de la VPS**; los snapshots del panel son un extra.

## Consecuencias

- **Positivas:** acceso desde cualquier lugar sin instalar nada; costo de infraestructura bajo y predecible.
- **Compromisos:** cada usuario necesita una app de autenticación en el teléfono; hay que definir el procedimiento cuando alguien lo pierde (reinicio por el Admin, auditado); dependemos de un proveedor fuera del país.

## Condición para reconsiderar

Si el hospital no acepta datos fuera de Argentina, se pasa a un proveedor con centro de datos local o al servidor del hospital: la arquitectura Docker Compose se traslada sin cambios de código (ADR-001). Si aparecen ataques sostenidos al login, se agrega restricción por país o una VPN para los roles con exportación.
