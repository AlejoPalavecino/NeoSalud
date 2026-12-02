# server

Módulos de dominio (docs/10 §2.2). Cada función: autorizar → validar con Zod → podar ramas
cerradas → guardar con control de versión → escribir auditoría, dentro de una transacción.
Solo corre en el servidor. Las pantallas nunca usan Prisma directamente.
