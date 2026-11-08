# syntax=docker/dockerfile:1.7
# Образ apps/api (NestJS + Fastify). Контекст сборки — корень репозитория.
#
# Рантайм совпадает с текущим prod под systemd (.release/avto05-api.service):
# `node --import @swc-node/register/esm-register src/main.ts`. dist/ не
# используется: workspace-пакеты (@avto05/validators, types, worker, db-типы)
# экспортируют сырые .ts, и api импортирует исходники @avto05/worker — plain
# node их не загрузит.
#
# Этот же образ запускает миграции (сервис `migrate` в infra/compose/prod.yml).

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

# Сначала только манифесты: слой install переиспользуется, пока не меняются зависимости.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.json ./
COPY apps/api/package.json apps/api/
COPY apps/worker/package.json apps/worker/
COPY packages/config/package.json packages/config/
COPY packages/db/package.json packages/db/
COPY packages/types/package.json packages/types/
COPY packages/validators/package.json packages/validators/

# Полный install (с devDependencies) подграфа api, а не deploy --prod:
# @swc-node/register, @swc/core и typescript — root devDependencies, а
# tsconfig api наследуется от @avto05/config (devDependency). Фильтр отсекает
# web/admin/mobile (Next, Expo, Storybook).
RUN --mount=type=cache,id=avto05-pnpm-store,target=/pnpm-store \
    pnpm install --frozen-lockfile --store-dir /pnpm-store --filter "@avto05/api..."

COPY packages/config packages/config
COPY packages/db packages/db
COPY packages/types packages/types
COPY packages/validators packages/validators
COPY apps/worker apps/worker
COPY apps/api apps/api

# Prisma client генерируется внутри образа, чтобы query engine совпал с ОС
# рантайма (linux-musl-openssl-3.0.x), а не с машиной разработчика.
RUN pnpm --filter @avto05/db generate \
 # Бинарники onnxruntime-node собраны под glibc и на musl не грузятся
 # (нет ld-linux-x86-64.so.2); без них blur-детектор уходит в штатный stub-режим,
 # а образ легче на ~215 МБ.
 && rm -rf node_modules/.pnpm/onnxruntime-node@*/node_modules/onnxruntime-node/bin

FROM node:${NODE_VERSION} AS runner
ENV NODE_ENV=production \
    CHECKPOINT_DISABLE=1 \
    PRISMA_HIDE_UPDATE_MESSAGE=1
# Версия релиза: коммит и время сборки передаёт deploy-скрипт. Labels позволяют
# проверить, что на проде запущен ровно тот коммит, который собирали.
ARG APP_VERSION=dev
ARG BUILD_TIME=unknown
LABEL org.opencontainers.image.revision="${APP_VERSION}" \
      org.opencontainers.image.created="${BUILD_TIME}"
# Файлы принадлежат root, процесс работает под node: код и зависимости read-only.
COPY --from=deps /repo /repo
WORKDIR /repo/apps/api
USER node
EXPOSE 4000
# Без curl/wget в образе; 127.0.0.1, а не localhost — в alpine localhost
# резолвится сначала в ::1, а api по умолчанию слушает только IPv4.
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/v1/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "--import", "@swc-node/register/esm-register", "src/main.ts"]
