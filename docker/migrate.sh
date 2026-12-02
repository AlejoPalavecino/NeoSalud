#!/bin/sh
# Aplica las migraciones pendientes. Si NEOSALUD_ENV no es prod, carga los usuarios demo
# (el seed no duplica: si ya existen, no hace nada).
set -e
pnpm exec prisma migrate deploy
if [ "$NEOSALUD_ENV" != "prod" ]; then
  pnpm exec tsx prisma/seed.ts
fi
