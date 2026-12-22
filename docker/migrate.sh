#!/bin/sh
# Aplica las migraciones pendientes. Si NEOSALUD_ENV no es prod, carga los usuarios demo
# (el seed no duplica: si ya existen, no hace nada).
# En la VPS, además, crea o actualiza el usuario de base con el que corre la aplicación.
set -e
pnpm exec prisma migrate deploy
if [ -n "$APP_DB_PASSWORD" ]; then
  pnpm exec tsx scripts/usuario-app.ts
fi
if [ "$NEOSALUD_ENV" != "prod" ]; then
  pnpm exec tsx prisma/seed.ts
fi
