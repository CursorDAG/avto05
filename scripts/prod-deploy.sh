#!/usr/bin/env bash
# =============================================================================
# Avto05 — деплой на прод (LXC 155).
#
# Запускается НА САМОМ LXC из разархивированного staging-дерева (см.
# scripts/deploy-prod.ps1):
#   bash scripts/prod-deploy.sh --commit=<short-sha> [--skip-meili]
#
# Что делает (по порядку):
#   1. preflight (staging, .env.prod, docker, свободное место);
#   2. бэкап БД + env, теги rollback-<timestamp> на текущие образы;
#   3. сборка api/worker/web/admin/monitor с APP_VERSION=<commit> и BUILD_TIME;
#   4. атомарная подмена дерева: /opt/avto05 -> /opt/avto05.prev-<ts>;
#   5. prisma migrate deploy;
#   6. запуск сервисов, ожидание healthcheck;
#   7. обновление индекса Meilisearch + backfill;
#   8. смоук: HTTP, /v1/health.version == commit, image labels == commit;
#   9. RELEASE-файл + журнал /opt/avto05.releases.log.
#
# При ошибке: откат дерева и образов на rollback-тег (БД не откатывается —
# дамп лежит в /opt/backups/pg-<ts>-predeploy.sql.gz).
# =============================================================================
set -euo pipefail

BASE=/opt/avto05
STAGING=/opt/avto05.staging
BACKUPS=/opt/backups
LOCK=/opt/avto05.deploy.lock
HISTORY=/opt/avto05.releases.log
BUILD_LOG=/var/log/avto05-build.log
SERVICES="api worker web admin monitor"
HEALTH_SERVICES="api worker web admin"
COMPOSE="docker compose -f infra/compose/prod.yml --env-file .env.prod"

COMMIT=""
SKIP_MEILI=0
for arg in "$@"; do
  case "$arg" in
    --commit=*) COMMIT="${arg#--commit=}" ;;
    --skip-meili) SKIP_MEILI=1 ;;
    *) echo "неизвестный аргумент: $arg"; exit 2 ;;
  esac
done
[ -n "$COMMIT" ] || { echo "использование: prod-deploy.sh --commit=<sha> [--skip-meili]"; exit 2; }

log()  { printf '[%s] %s\n' "$(date +%H:%M:%S)" "$*"; }
fail() { log "DEPLOY_FAILED: $*"; exit 1; }

# --- защита от параллельного деплоя -----------------------------------------
if [ -e "$LOCK" ] && kill -0 "$(cat "$LOCK" 2>/dev/null)" 2>/dev/null; then
  fail "уже идёт деплой (pid $(cat "$LOCK"))"
fi
echo $$ > "$LOCK"

SWAPPED=0
PREV=""
ROLLBACK_TAG=""

cleanup() { rm -f "$LOCK"; }

rollback() {
  log "ROLLBACK: возвращаю предыдущее дерево и образы"
  if [ "$SWAPPED" = "1" ] && [ -n "$PREV" ] && [ -d "$PREV" ]; then
    FAILED_DIR="/opt/avto05.failed-$(date +%Y%m%d-%H%M%S)"
    mv "$BASE" "$FAILED_DIR" 2>/dev/null || rm -rf "$BASE"
    mv "$PREV" "$BASE"
    for s in $SERVICES; do
      docker tag "avto05/$s:$ROLLBACK_TAG" "avto05/$s:latest" 2>/dev/null || true
    done
    ( cd "$BASE" && $COMPOSE up -d --no-deps api worker web admin monitor ) || true
    log "ROLLBACK: несостоявшееся дерево сохранено в $FAILED_DIR"
  fi
  log "ROLLBACK: дерево/образы восстановлены. БД автоматически НЕ откатывается;"
  log "ROLLBACK: если миграция несовместима — восстанови $BACKUPS/pg-*-predeploy.sql.gz вручную."
}

on_exit() {
  code=$?
  trap - EXIT
  if [ "$code" -ne 0 ]; then
    rollback
    log "DEPLOY_FAILED: exit code $code"
  fi
  cleanup
}
trap on_exit EXIT

TS="$(date +%Y%m%d-%H%M%S)"
ROLLBACK_TAG="rollback-$TS"
log "DEPLOY: commit=$COMMIT ts=$TS"

# --- 1. preflight ------------------------------------------------------------
[ -d "$STAGING" ] || fail "нет $STAGING (staging не распакован)"
[ -f "$STAGING/.env.prod" ] || fail "нет $STAGING/.env.prod (env не скопирован)"
[ -f "$BASE/.env.prod" ] || fail "нет $BASE/.env.prod"
cd "$STAGING"
docker compose version >/dev/null || fail "docker compose недоступен"
AVAIL_GB=$(df -BG --output=avail / | tail -1 | tr -dc '0-9')
[ -n "$AVAIL_GB" ] && [ "$AVAIL_GB" -ge 6 ] || fail "мало места: ${AVAIL_GB:-?}G, нужно >=6G (docker builder prune -f)"
log "preflight ok: свободно ${AVAIL_GB}G"

# --- 2. backup ---------------------------------------------------------------
mkdir -p "$BACKUPS"
cp "$BASE/.env.prod" "$BACKUPS/env.prod-$TS"
DBURL=$(grep -E '^DATABASE_URL=' "$BASE/.env.prod" | head -1 | cut -d= -f2- | cut -d? -f1)
docker exec avto05-postgres pg_dump "$DBURL" | gzip > "$BACKUPS/pg-$TS-predeploy.sql.gz" || fail "pg_dump упал"
gzip -t "$BACKUPS/pg-$TS-predeploy.sql.gz" || fail "дамп БД битый"
log "backup ok: env + pg ($BACKUPS/pg-$TS-predeploy.sql.gz)"

for s in $SERVICES; do
  if docker image inspect "avto05/$s:latest" >/dev/null 2>&1; then
    docker tag "avto05/$s:latest" "avto05/$s:$ROLLBACK_TAG"
  fi
done
log "rollback-образы помечены: $ROLLBACK_TAG"

# --- 3. build ----------------------------------------------------------------
cp "$BASE/.env.prod" "$STAGING/.env.prod"
chmod 600 "$STAGING/.env.prod"
export APP_VERSION="$COMMIT"
export BUILD_TIME="$TS"
: > "$BUILD_LOG"
for s in $SERVICES; do
  log "build $s"
  if ! $COMPOSE build "$s" >> "$BUILD_LOG" 2>&1; then
    tail -40 "$BUILD_LOG"
    fail "сборка $s упала (лог: $BUILD_LOG)"
  fi
done
log "build ok: $SERVICES"

# --- 4. cutover --------------------------------------------------------------
PREV="/opt/avto05.prev-$TS"
mv "$BASE" "$PREV"
mv "$STAGING" "$BASE"
SWAPPED=1
cd "$BASE"
log "дерево заменено: prev=$PREV"

# --- 5. migrations -----------------------------------------------------------
if ! $COMPOSE run --rm migrate >> "$BUILD_LOG" 2>&1; then
  tail -40 "$BUILD_LOG"
  fail "миграции не применились (см. $BUILD_LOG)"
fi
log "миграции применены"

# --- 6. start + health -------------------------------------------------------
$COMPOSE up -d --no-deps api worker web admin
log "сервисы запущены, ждём healthcheck (до 3 мин)"
unhealthy=""
for i in $(seq 1 60); do
  unhealthy=""
  for c in $HEALTH_SERVICES; do
    st=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "avto05-$c" 2>/dev/null || echo missing)
    [ "$st" = "healthy" ] || unhealthy="$unhealthy $c=$st"
  done
  [ -z "$unhealthy" ] && break
  sleep 3
done
[ -z "$unhealthy" ] || fail "контейнеры не healthy:$unhealthy"
log "healthcheck ok"

# monitor зависит от api — поднимаем после того, как api стал healthy
$COMPOSE up -d --no-deps monitor

# --- 7. meilisearch ----------------------------------------------------------
if [ "$SKIP_MEILI" != "1" ]; then
  if ! $COMPOSE run --rm --no-deps worker node --import @swc-node/register/esm-register scripts/setup-meili-index.ts >> "$BUILD_LOG" 2>&1; then
    tail -20 "$BUILD_LOG"; fail "setup-meili-index упал"
  fi
  if ! $COMPOSE run --rm --no-deps worker node --import @swc-node/register/esm-register scripts/backfill-meili.ts >> "$BUILD_LOG" 2>&1; then
    tail -20 "$BUILD_LOG"; fail "backfill-meili упал"
  fi
  log "Meilisearch: настройки обновлены, индекс перезалит"
fi

# --- 8. smoke ----------------------------------------------------------------
check_http() {
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$1" || echo 000)
  [ "$code" = "200" ] || fail "smoke $2: HTTP $code ($1)"
}
check_http "http://127.0.0.1:4000/v1/health" "api /health"
check_http "http://127.0.0.1:4000/v1/ready" "api /ready"
check_http "http://127.0.0.1:3000/" "web /"
check_http "http://127.0.0.1:3001/login" "admin /login"

RUNNING_VERSION=$(curl -s --max-time 10 http://127.0.0.1:4000/v1/health | sed -n 's/.*"version":"\([^"]*\)".*/\1/p')
[ "$RUNNING_VERSION" = "$COMMIT" ] || fail "версия API не совпадает: в рантайме '$RUNNING_VERSION', ждали '$COMMIT'"
for c in $HEALTH_SERVICES; do
  rev=$(docker inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "avto05-$c")
  [ "$rev" = "$COMMIT" ] || fail "образ $c собран из '$rev', а деплоим '$COMMIT'"
done
docker exec avto05-worker node -e "fetch('http://127.0.0.1:4100/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" || fail "worker /health"
log "smoke ok: все сервисы живы, версия $COMMIT"

# --- 9. обслуживание: чистим кэш, чтобы следующий деплой не упёрся в диск -----
docker image prune -f >/dev/null 2>&1 || true
docker builder prune -f --keep-storage 2GB >/dev/null 2>&1 || true
# rollback-теги: оставляем только два последних релиза на каждый сервис
for s in $SERVICES; do
  n=0
  for tag in $(docker images --format '{{.Repository}}:{{.Tag}}' | grep "^avto05/$s:rollback-" | sort -r); do
    n=$((n + 1))
    if [ "$n" -gt 2 ]; then docker rmi "$tag" >/dev/null 2>&1 || true; fi
  done
done
log "docker cache/build cleanup ok"

# --- 10. release stamp -------------------------------------------------------
IMAGES=""
for s in $SERVICES; do
  IMAGES="$IMAGES $s=$(docker image inspect --format '{{.Id}}' "avto05/$s:latest" | cut -c1-19)"
done
{
  echo "commit=$COMMIT"
  echo "deployed_at=$(date -Is)"
  echo "deployed_by=scripts/prod-deploy.sh"
  echo "images=$IMAGES"
  echo "prev_tree=$PREV"
  echo "rollback_tag=$ROLLBACK_TAG"
  echo "db_backup=$BACKUPS/pg-$TS-predeploy.sql.gz"
} > "$BASE/RELEASE"
echo "$(date -Is) commit=$COMMIT rollback_tag=$ROLLBACK_TAG" >> "$HISTORY"

# фиксируем версию в env: ручной 'docker compose up' позже не откатит /v1/health к dev
sed -i '/^APP_VERSION=/d' "$BASE/.env.prod"
echo "APP_VERSION=$COMMIT" >> "$BASE/.env.prod"
chmod 600 "$BASE/.env.prod"

# держим только два предыдущих дерева
ls -dt /opt/avto05.prev-* 2>/dev/null | tail -n +3 | xargs -r rm -rf

log "DEPLOY_OK commit=$COMMIT"
