# Registro de Decisiones de Arquitectura (ADR)

Este directorio documenta las decisiones estructurales duraderas de NeoSalud, sus alternativas evaluadas, los costos de cambio y las condiciones bajo las cuales deberían revisarse.

| ID | Título | Estado | Fecha |
| :--- | :--- | :--- | :--- |
| [ADR-001](./ADR-001-arquitectura-vps-sin-ia.md) | Arquitectura web contenerizada en VPS con PostgreSQL y motor 100% determinístico (sin IA) | **Aprobado** | 2026-11-22 |
| [ADR-002](./ADR-002-backend-ts-prisma-vs-python.md) | Elección de tecnología de backend: Next.js/TS + Prisma (aprobado sobre Python/FastAPI) | **Aprobado** | 2026-11-22 |
| [ADR-003](./ADR-003-ambientes-y-estrategia-datos.md) | Estrategia de 4 ambientes (`dev`, `test`, `preprod`, `prod`), arranque limpio e importación Excel/CSV | **Aprobado** | 2026-11-22 |
| [ADR-004](./ADR-004-modelo-datos-esquema-declarativo.md) | Modelo de datos: núcleo relacional + ficha en JSONB validada por un esquema declarativo | **Aprobado** | 2026-12-02 |
| [ADR-005](./ADR-005-vps-acceso-externo.md) | VPS comercial (HostGator, San Pablo) con acceso desde internet protegido por 2FA obligatorio | **Aprobado** | 2026-12-02 |
