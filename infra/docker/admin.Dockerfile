# syntax=docker/dockerfile:1.7
# Multi-stage Dockerfile для apps/admin (Next.js standalone).

ARG NODE_VERSION=20-alpine

FROM node:${NODE_VERSION} AS deps
WORKDIR /repo
RUN apk add --no-cache libc6-compat \
 && corepack enable \
 && corepack prepare pnpm@9.15.0 --activate
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json turbo.json ./
COPY packages ./packages
COPY apps/admin ./apps/admin
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

FROM node:${NODE_VERSION} AS builder
WORKDIR /repo
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
COPY --from=deps /repo /repo
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @avto05/admin... build

FROM node:${NODE_VERSION} AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN addgroup -S app && adduser -S app -G app
COPY --from=builder --chown=app:app /repo/apps/admin/.next/standalone ./
COPY --from=builder --chown=app:app /repo/apps/admin/.next/static ./apps/admin/.next/static
COPY --from=builder --chown=app:app /repo/apps/admin/public ./apps/admin/public
USER app
EXPOSE 3001
ENV PORT=3001
CMD ["node", "apps/admin/server.js"]
