# syntax=docker/dockerfile:1.7
#
# Локальный Dockerfile трека T4-o4-models для worker'а с активированным
# blur-pipeline. Включает скачивание и валидацию ONNX-моделей (plate + face)
# на этапе build.
#
# Монорепозиторный production-Dockerfile живёт в `infra/docker/worker.Dockerfile`
# и не трогается без явной infra-задачи (см. .orchestrator/policy.md
# «Абсолютные красные линии»). При следующей infra-задаче нужно перенести
# секцию `AS models` + COPY `/models` в runner-stage того Dockerfile.

ARG NODE_VERSION=20-alpine

# ─── deps ────────────────────────────────────────────────────────────────────
FROM node:${NODE_VERSION} AS deps
WORKDIR /repo
RUN apk add --no-cache libc6-compat \
 && corepack enable \
 && corepack prepare pnpm@9.15.0 --activate
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json turbo.json ./
COPY packages ./packages
COPY apps/worker ./apps/worker
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# ─── builder ─────────────────────────────────────────────────────────────────
FROM node:${NODE_VERSION} AS builder
WORKDIR /repo
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
COPY --from=deps /repo /repo
RUN pnpm --filter @avto05/worker... build

# ─── prod-deps ───────────────────────────────────────────────────────────────
FROM node:${NODE_VERSION} AS prod-deps
WORKDIR /repo
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
COPY --from=builder /repo /repo
RUN pnpm --filter @avto05/worker deploy --prod /out

# ─── models ──────────────────────────────────────────────────────────────────
# Отдельный stage — чтобы скачивание моделей кэшировалось независимо от кода.
# При смене SHA (т.е. смене версии модели) этот layer инвалидируется, остальные
# остаются от предыдущего build.
FROM alpine:3.20 AS models
RUN apk add --no-cache curl coreutils
WORKDIR /models
ARG PLATE_MODEL_URL=https://huggingface.co/onnx-community/yolos-small-finetuned-license-plate-detection-ONNX/resolve/52df1a4ef5e4ac49f7f0c4e4bb061228ebe87159/onnx/model.onnx
ARG FACE_MODEL_URL=https://huggingface.co/RuteNL/SCRFD-face-detection-ONNX/resolve/3d9a1b3bc9f8a50635817929118fb9184f5bc30b/500m.onnx
ARG PLATE_MODEL_SHA256=bfe7c23754d2b594c6cf162c9136f06620e5a8dd3e35c8e36d42daa0f3ce6b64
ARG FACE_MODEL_SHA256=72ce8732254ed6678d78e8a8c4b8bf2d4258128afe714edec877eaa90f7b7958
RUN set -eu \
 && curl -fL -o plate-detector.onnx "${PLATE_MODEL_URL}" \
 && curl -fL -o face-detector.onnx  "${FACE_MODEL_URL}" \
 && echo "${PLATE_MODEL_SHA256}  plate-detector.onnx" | sha256sum -c - \
 && echo "${FACE_MODEL_SHA256}  face-detector.onnx"   | sha256sum -c -

# ─── runner ──────────────────────────────────────────────────────────────────
FROM node:${NODE_VERSION} AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S app && adduser -S app -G app
COPY --from=prod-deps --chown=app:app /out /app
COPY --from=models    --chown=app:app /models /app/models
USER app
# healthcheck — основной runtime-сигнал воркера находится в логах BullMQ; для
# compose достаточно liveness через существование process'а (Docker default).
CMD ["node", "dist/main.js"]
