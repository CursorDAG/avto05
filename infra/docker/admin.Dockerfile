# syntax=docker/dockerfile:1.7
# Образ apps/admin (Next.js 15, output: 'standalone'). Контекст — корень репозитория.
#
# NEXT_PUBLIC_API_URL инлайнится при `next build` (в т.ч. в middleware и route
# handlers), поэтому это build arg. ADMIN_SESSION_* — runtime env.

ARG NODE_VERSION=22-alpine

FROM node:${NODE_VERSION} AS builder
WORKDIR /repo
ENV CI=1 \
    HUSKY=0 \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    NEXT_TELEMETRY_DISABLED=1
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.json ./
COPY apps/admin/package.json apps/admin/
COPY packages/config/package.json packages/config/
COPY packages/types/package.json packages/types/
COPY packages/ui/package.json packages/ui/
COPY packages/validators/package.json packages/validators/
RUN --mount=type=cache,id=avto05-pnpm-store,target=/pnpm-store \
    pnpm install --frozen-lockfile --store-dir /pnpm-store --filter "@avto05/admin..."

COPY packages/config packages/config
COPY packages/types packages/types
COPY packages/ui packages/ui
COPY packages/validators packages/validators
COPY apps/admin apps/admin

ARG NEXT_PUBLIC_API_URL
# Без явной проверки env.ts молча подставит http://localhost:4000/v1.
RUN test -n "$NEXT_PUBLIC_API_URL" \
 || { echo 'build arg NEXT_PUBLIC_API_URL обязателен' >&2; exit 1; }
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
RUN pnpm --filter @avto05/admin build

FROM node:${NODE_VERSION} AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    # Иначе standalone-сервер слушает hostname контейнера и недоступен по 127.0.0.1.
    HOSTNAME=0.0.0.0 \
    PORT=3001
ARG APP_VERSION=dev
ARG BUILD_TIME=unknown
LABEL org.opencontainers.image.revision="${APP_VERSION}" \
      org.opencontainers.image.created="${BUILD_TIME}"
# У admin нет public/ — копируем только standalone и static.
COPY --from=builder --chown=node:node /repo/apps/admin/.next/standalone ./
COPY --from=builder --chown=node:node /repo/apps/admin/.next/static ./apps/admin/.next/static
USER node
EXPOSE 3001
# /login рендерится без сессии и без запросов к API.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/login').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "apps/admin/server.js"]
