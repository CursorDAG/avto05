# syntax=docker/dockerfile:1.7
# Образ apps/worker (BullMQ + sharp). Контекст сборки — корень репозитория.
#
# Запуск тем же способом, что и api (см. infra/docker/api.Dockerfile):
# `node --import @swc-node/register/esm-register src/main.ts` — workspace-пакеты
# экспортируют сырые .ts, dist/ для рантайма не годится.
#
# Blur (onnxruntime-node) в этом образе работает в stub-режиме: ORT собран под
# glibc, а ONNX-модели не входят в контекст сборки. Для реального blur нужен
# glibc-базовый образ и отдельный stage скачивания моделей (см. apps/worker/Dockerfile).

ARG NODE_VERSION=22-alpine

FROM node:${NODE_VERSION} AS deps
WORKDIR /repo
ENV CI=1 \
    HUSKY=0 \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    CHECKPOINT_DISABLE=1 \
    PRISMA_HIDE_UPDATE_MESSAGE=1 \
    # postinstall onnxruntime-node по умолчанию качает CUDA-провайдеры с NuGet.
    ONNXRUNTIME_NODE_INSTALL=skip
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.json ./
COPY apps/worker/package.json apps/worker/
COPY packages/config/package.json packages/config/
COPY packages/db/package.json packages/db/
COPY packages/types/package.json packages/types/
COPY packages/validators/package.json packages/validators/

# Полный install подграфа worker: @swc-node/register, @swc/core, typescript —
# root devDependencies, tsconfig наследуется от @avto05/config (devDependency).
RUN --mount=type=cache,id=avto05-pnpm-store,target=/pnpm-store \
    pnpm install --frozen-lockfile --store-dir /pnpm-store --filter "@avto05/worker..."

COPY packages/config packages/config
COPY packages/db packages/db
COPY packages/types packages/types
COPY packages/validators packages/validators
COPY apps/worker apps/worker

# Prisma engine под ОС рантайма (linux-musl-openssl-3.0.x).
RUN pnpm --filter @avto05/db generate \
 # glibc-бинарники ORT на musl не грузятся — только вес образа.
 && rm -rf node_modules/.pnpm/onnxruntime-node@*/node_modules/onnxruntime-node/bin

FROM node:${NODE_VERSION} AS runner
ENV NODE_ENV=production \
    CHECKPOINT_DISABLE=1 \
    PRISMA_HIDE_UPDATE_MESSAGE=1
ARG APP_VERSION=dev
ARG BUILD_TIME=unknown
LABEL org.opencontainers.image.revision="${APP_VERSION}" \
      org.opencontainers.image.created="${BUILD_TIME}"
COPY --from=deps /repo /repo
WORKDIR /repo/apps/worker
USER node
EXPOSE 4100
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.WORKER_PORT||4100)+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "--import", "@swc-node/register/esm-register", "src/main.ts"]
