# syntax=docker/dockerfile:1.7
# Multi-stage Dockerfile для apps/api (NestJS + Fastify).
# Параметризован APP_NAME=api для переиспользования.

ARG NODE_VERSION=20-alpine

# ---------- deps: install ВСЕХ workspace зависимостей ----------
FROM node:${NODE_VERSION} AS deps
WORKDIR /repo
RUN apk add --no-cache libc6-compat \
 && corepack enable \
 && corepack prepare pnpm@9.15.0 --activate

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY turbo.json ./
COPY packages ./packages
COPY apps/api ./apps/api

RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# ---------- builder ----------
FROM node:${NODE_VERSION} AS builder
WORKDIR /repo
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
COPY --from=deps /repo /repo
RUN pnpm --filter @avto05/api... build

# ---------- pruned deps (prod only) ----------
FROM node:${NODE_VERSION} AS prod-deps
WORKDIR /repo
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
COPY --from=builder /repo /repo
RUN pnpm --filter @avto05/api deploy --prod /out

# ---------- runtime ----------
FROM node:${NODE_VERSION} AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S app && adduser -S app -G app
COPY --from=prod-deps --chown=app:app /out /app
USER app
EXPOSE 4000
CMD ["node", "dist/main.js"]
