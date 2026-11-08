#requires -Version 5.1
<#
.SYNOPSIS
  Деплой avto05.ru на прод (Proxmox, LXC 155) одной командой.

.DESCRIPTION
  Оркестратор на стороне разработчика:
    1. проверяет git (деплоится ТОЛЬКО закоммиченный HEAD), опционально typecheck;
    2. пакует HEAD через 'git archive' (без node_modules/.env/.git);
    3. заливает архив на Proxmox-хост и в LXC 155, распаковывает staging-дерево;
    4. запускает scripts/prod-deploy.sh на LXC (detached) и стримит лог;
    5. проверяет /api/v1/health.version == commit и печатает RELEASE.

  Все четыре сервиса (api/worker/web/admin) всегда собираются и поднимаются
  из ОДНОГО коммита; серверный скрипт проверяет image labels и версию API и
  откатывает дерево/образы при любой ошибке — «прод из разных версий» больше
  не воспроизводится.

.PARAMETER AllowDirty
  Разрешить запуск при грязном рабочем дереве (деплоится HEAD, изменения не попадут).

.PARAMETER SkipChecks
  Не запускать typecheck/validate:catalog перед деплоем.

.PARAMETER SkipMeili
  Не обновлять индекс Meilisearch (настройки + backfill).

.EXAMPLE
  pnpm deploy:prod
.EXAMPLE
  pnpm deploy:prod -- -SkipChecks -SkipMeili
#>
[CmdletBinding()]
param(
  [switch]$AllowDirty,
  [switch]$SkipChecks,
  [switch]$SkipMeili,
  [string]$ProdHost = $(if ($env:AVTO05_PROD_HOST) { $env:AVTO05_PROD_HOST } else { '192.168.88.222' }),
  [string]$ProdUser = $(if ($env:AVTO05_PROD_USER) { $env:AVTO05_PROD_USER } else { 'root' }),
  [string]$SshKey = $(if ($env:AVTO05_PROD_SSH_KEY) { $env:AVTO05_PROD_SSH_KEY } else { (Join-Path $env:USERPROFILE '.ssh\proxmox_key') }),
  [int]$LxcId = 155,
  [int]$TimeoutMinutes = 45
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo

function Fail([string]$Message) {
  Write-Host "\nОШИБКА: $Message" -ForegroundColor Red
  exit 1
}
function Step([string]$Message) { Write-Host "\n=== $Message ===" -ForegroundColor Cyan }
function Invoke-Ssh([string]$Command) {
  $target = "$ProdUser@$ProdHost"
  $sshArgs = @('-i', $SshKey, '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=no', '-o', 'ConnectTimeout=10', $target, $Command)
  $out = & ssh @sshArgs 2>&1
  return @{ Code = $LASTEXITCODE; Output = ($out | Out-String) }
}

if (-not (Test-Path $SshKey)) { Fail "SSH-ключ не найден: $SshKey (передай -SshKey или AVTO05_PROD_SSH_KEY)" }

# --- 0. git -------------------------------------------------------------
$dirty = (& git status --porcelain) -join "`n"
if ($dirty -and -not $AllowDirty) {
  Fail ("рабочее дерево грязное — закоммить изменения или запусти с -AllowDirty " +
        "(тогда задеплоится только HEAD, локальные правки не попадут).`n" + $dirty)
}
if ($dirty) { Write-Host 'ВНИМАНИЕ: в рабочем дереве есть незакоммиченные изменения — деплоится HEAD.' -ForegroundColor Yellow }
$commit = (& git rev-parse --short=12 HEAD).Trim()
$branch = (& git rev-parse --abbrev-ref HEAD).Trim()
Write-Host "Деплой avto05.ru: commit $commit (branch $branch) -> $ProdUser@$ProdHost, LXC $LxcId" -ForegroundColor Green
Write-Host "SSH-ключ: $SshKey"

$probe = Invoke-Ssh 'echo PROD_OK'
if ($probe.Code -ne 0 -or $probe.Output -notmatch 'PROD_OK') { Fail "нет SSH до $ProdUser@$ProdHost (ключ $SshKey): $($probe.Output)" }

# --- 1. проверки --------------------------------------------------------
if (-not $SkipChecks) {
  Step 'Проверки: typecheck + validate:catalog'
  & pnpm typecheck
  if ($LASTEXITCODE -ne 0) { Fail 'pnpm typecheck упал' }
  & pnpm --filter '@avto05/db' validate:catalog
  if ($LASTEXITCODE -ne 0) { Fail 'validate:catalog упал' }
} else {
  Write-Host 'Проверки пропущены (-SkipChecks)' -ForegroundColor Yellow
}

# --- 2. архив HEAD ------------------------------------------------------
Step "Архив HEAD ($commit)"
$archive = Join-Path $env:TEMP "avto05-deploy-$commit.tar.gz"
if (Test-Path $archive) { Remove-Item $archive -Force }
& git archive --format=tar.gz -o $archive HEAD
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $archive)) { Fail 'git archive не создал архив' }
$sizeMb = [math]::Round((Get-Item $archive).Length / 1MB, 1)
Write-Host "  архив: $sizeMb MB"

# --- 3. заливка и staging ------------------------------------------------
Step "Заливка на $ProdHost"
$scpArgs = @('-i', $SshKey, '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=no', $archive, "$ProdUser@${ProdHost}:/tmp/avto05-deploy.tar.gz")
& scp @scpArgs
if ($LASTEXITCODE -ne 0) { Fail 'scp архива не удался' }

Step "Распаковка staging в LXC $LxcId"
$extract = "pct push $LxcId /tmp/avto05-deploy.tar.gz /tmp/avto05-deploy.tar.gz && " +
  "pct exec $LxcId -- bash -lc 'rm -rf /opt/avto05.staging && mkdir -p /opt/avto05.staging && " +
  "tar -xzf /tmp/avto05-deploy.tar.gz -C /opt/avto05.staging && " +
  "cp /opt/avto05/.env.prod /opt/avto05.staging/.env.prod && chmod 600 /opt/avto05.staging/.env.prod && echo STAGING_OK'"
$prep = Invoke-Ssh $extract
if ($prep.Output -notmatch 'STAGING_OK') { Fail "не удалось подготовить staging: $($prep.Output)" }

# --- 4. запуск деплоя (detached) ----------------------------------------
Step 'Запуск деплоя на сервере'
$skipArg = if ($SkipMeili) { ' --skip-meili' } else { '' }
$start = "timeout 25 pct exec $LxcId -- bash -lc 'rm -f /opt/avto05.deploy.log; " +
  "setsid bash /opt/avto05.staging/scripts/prod-deploy.sh --commit=$commit$skipArg " +
  "> /opt/avto05.deploy.log 2>&1 < /dev/null & echo DEPLOY_STARTED'"
$started = Invoke-Ssh $start
if ($started.Output -notmatch 'DEPLOY_STARTED') {
  # pct exec иногда не отдаёт EOF, пока жив дочерний процесс — проверяем по логу
  $check = Invoke-Ssh "pct exec $LxcId -- timeout 10 sh -c 'tail -n 5 /opt/avto05.deploy.log 2>/dev/null'"
  if ($check.Output -notmatch 'DEPLOY:') { Fail "деплой не запустился: $($started.Output)$($check.Output)" }
}

# --- 5. стрим лога --------------------------------------------------------
Step 'Ход деплоя'
$deadline = (Get-Date).AddMinutes($TimeoutMinutes)
$printed = @{}
$ok = $false
$failed = $false
while ((Get-Date) -lt $deadline) {
  $tail = Invoke-Ssh "pct exec $LxcId -- timeout 10 tail -n 100 /opt/avto05.deploy.log 2>/dev/null"
  foreach ($line in ($tail.Output -split "`n")) {
    $l = $line.TrimEnd()
    if ($l -and -not $printed.ContainsKey($l)) { $printed[$l] = $true; Write-Host "  $l" }
  }
  if ($tail.Output -match 'DEPLOY_OK') { $ok = $true; break }
  if ($tail.Output -match 'DEPLOY_FAILED') { $failed = $true; break }
  Start-Sleep -Seconds 8
}

if (-not $ok) {
  Write-Host "\nПоследние строки лога:" -ForegroundColor Yellow
  $tail = Invoke-Ssh "pct exec $LxcId -- timeout 10 tail -n 40 /opt/avto05.deploy.log 2>/dev/null"
  Write-Host $tail.Output
  if ($failed) { Fail "деплой завершился с ошибкой (см. /opt/avto05.deploy.log)" }
  Fail "таймаут деплоя ($TimeoutMinutes мин). Проверь лог: /opt/avto05.deploy.log"
}

# --- 6. итог -------------------------------------------------------------
$release = Invoke-Ssh "pct exec $LxcId -- cat /opt/avto05/RELEASE"
Step 'RELEASE'
Write-Host $release.Output.Trim()

try {
  $health = Invoke-RestMethod -Uri 'https://avto05.ru/api/v1/health' -TimeoutSec 20
  if ($health.version -ne $commit) { Fail "ПУБЛИЧНАЯ проверка: /api/v1/health.version = '$($health.version)', ждали '$commit'" }
  Write-Host "\nПрод https://avto05.ru отдаёт commit $commit — версии совпадают." -ForegroundColor Green
} catch {
  Fail "не удалось проверить https://avto05.ru/api/v1/health: $_"
}

Write-Host "\nДЕПЛОЙ УСПЕШЕН: commit $commit" -ForegroundColor Green
Write-Host "Откат: docker tag avto05/<svc>:rollback-<ts> avto05/<svc>:latest + up -d (см. docs/DEPLOY.md)"