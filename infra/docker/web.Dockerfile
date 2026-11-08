# syntax=docker/dockerfile:1.7
# Образ apps/web (Next.js 15, output: 'standalone'). Контекст — корень репозитория.
#
# NEXT_PUBLIC_* инлайнятся в клиентский и серверный бандл на этапе `next build`,
# поэтому это build args, а не runtime env: смена домена API = пересборка образа.

ARG NODE_VERSION=22-alpine

FROM node:${NODE_VERSION} AS builder
WORKDIR /repo
ENV CI=1 \
    HUSKY=0 \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    NEXT_TELEMETRY_DISABLED=1
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.json ./
COPY apps/web/package.json apps/web/
COPY packages/config/package.json packages/config/
COPY packages/types/package.json packages/types/
COPY packages/ui/package.json packages/ui/
COPY packages/validators/package.json packages/validators/
RUN --mount=type=cache,id=avto05-pnpm-store,target=/pnpm-store \
    pnpm install --frozen-lockfile --store-dir /pnpm-store --filter "@avto05/web..."

COPY packages/config packages/config
COPY packages/types packages/types
COPY packages/ui packages/ui
COPY packages/validators packages/validators
COPY apps/web apps/web

ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_WS_URL
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_PLAUSIBLE_DOMAIN=
ARG NEXT_PUBLIC_POSTHOG_KEY=
ARG NEXT_PUBLIC_POSTHOG_HOST=https://eu.posthog.com
# Внутренний адрес MinIO для rewrite /media/*. В браузер не попадает.
ARG MEDIA_INTERNAL_URL=http://localhost:9000/avto05-media
# Без явной проверки env.ts молча подставит localhost-дефолты, и браузер
# в проде пойдёт на http://localhost:4000.
RUN test -n "$NEXT_PUBLIC_API_URL" && test -n "$NEXT_PUBLIC_WS_URL" && test -n "$NEXT_PUBLIC_SITE_URL" \
 || { echo 'build args NEXT_PUBLIC_API_URL, NEXT_PUBLIC_WS_URL, NEXT_PUBLIC_SITE_URL обязательны' >&2; exit 1; }
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL} \
    NEXT_PUBLIC_WS_URL=${NEXT_PUBLIC_WS_URL} \
    NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL} \
    NEXT_PUBLIC_PLAUSIBLE_DOMAIN=${NEXT_PUBLIC_PLAUSIBLE_DOMAIN} \
    NEXT_PUBLIC_POSTHOG_KEY=${NEXT_PUBLIC_POSTHOG_KEY} \
    NEXT_PUBLIC_POSTHOG_HOST=${NEXT_PUBLIC_POSTHOG_HOST} \
    MEDIA_INTERNAL_URL=${MEDIA_INTERNAL_URL}
RUN pnpm --filter @avto05/web build

FROM node:${NODE_VERSION} AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    # Иначе standalone-сервер слушает hostname контейнера и недоступен по 127.0.0.1.
    HOSTNAME=0.0.0.0 \
    PORT=3000
ARG APP_VERSION=dev
ARG BUILD_TIME=unknown
LABEL org.opencontainers.image.revision="${APP_VERSION}" \
      org.opencontainers.image.created="${BUILD_TIME}"
# Владелец node: ISR и image optimizer пишут в .next/ во время работы.
COPY --from=builder --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=builder --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=node:node /repo/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
# robots.txt не ходит в API: healthcheck не краснеет из-за упавшего бэкенда.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/robots.txt').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "apps/web/server.js"]
