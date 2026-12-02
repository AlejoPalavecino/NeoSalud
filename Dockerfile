# Imagen de NeoSalud (docs/10 §6). Tres etapas:
#   deps    → dependencias completas (también la usa el contenedor de migraciones)
#   build   → compila Next en modo standalone
#   runtime → solo lo necesario para correr la app, sin herramientas de desarrollo
FROM node:24-alpine AS deps
WORKDIR /app
RUN --mount=type=secret,id=ca,required=false \
    if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi; \
    corepack enable && corepack prepare pnpm@10.28.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY prisma ./prisma
COPY prisma.config.ts ./
# Certificado extra opcional para redes con proxy propio (por ejemplo, la de un hospital):
#   docker build --secret id=ca,src=/ruta/ca.crt ...   Sin el secreto, no cambia nada.
RUN --mount=type=secret,id=ca,required=false \
    if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi; \
    pnpm install --frozen-lockfile

FROM deps AS build
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm exec prisma generate && pnpm build

# Contenedor de un solo uso: aplica migraciones y, fuera de producción, carga el seed demo.
FROM build AS migrate
CMD ["sh", "docker/migrate.sh"]

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S neosalud && adduser -S neosalud -G neosalud
COPY --from=build --chown=neosalud:neosalud /app/.next/standalone ./
COPY --from=build --chown=neosalud:neosalud /app/.next/static ./.next/static
USER neosalud
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --retries=5 CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "server.js"]
