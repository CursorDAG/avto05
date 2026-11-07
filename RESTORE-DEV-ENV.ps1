<#
  Поднимает dev-окружение avto05.ru: Docker Desktop -> infra-контейнеры -> миграции -> Prisma Client -> pnpm dev.
  Двойной клик: RESTORE-DEV-ENV.cmd
  Вручную:      powershell -NoProfile -ExecutionPolicy Bypass -File .\RESTORE-DEV-ENV.ps1 [-SkipDev]
  Файл сохранён в UTF-8 с BOM: без BOM Windows PowerShell 5.1 читает его как cp1251 и ломается на кириллице.
#>
[CmdletBinding()]
param(
    # scripts/dev-host-mcp.mjs запускает pnpm dev сам, чтобы знать PID и уметь его остановить.
    [switch]$SkipDev
)

$ErrorActionPreference = 'Continue'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }

$Root     = $PSScriptRoot
$Compose  = Join-Path $Root 'infra\compose\dev.yml'
$EnvFile  = Join-Path $Root '.env'

# Порты берём из dev-скриптов приложений, а не хардкодом: web уже переезжал
# 3000 -> 3100, и старый список врал, принимая чужой сервис на :3000 за наш dev.
function Get-DevPort([string]$App, [int]$Default) {
    $pkg = Join-Path $Root "apps\$App\package.json"
    if (Test-Path -LiteralPath $pkg) {
        $json = Get-Content -LiteralPath $pkg -Raw | ConvertFrom-Json
        if ($json.scripts.dev -match '-p\s+(\d+)') { return [int]$Matches[1] }
    }
    return $Default
}
$DevPorts = @((Get-DevPort 'web' 3000), (Get-DevPort 'admin' 3001), 4000)

function Step([int]$N, [string]$Text) { Write-Host ''; Write-Host "[$N/5] $Text" -ForegroundColor Yellow }
function Ok([string]$Text)   { Write-Host "  [OK] $Text" -ForegroundColor Green }
function Warn([string]$Text) { Write-Host "  [!]  $Text" -ForegroundColor DarkYellow }
function Fail([string]$Text) { Write-Host "  [X]  $Text" -ForegroundColor Red; exit 1 }

function Test-Port([int]$Port) {
    foreach ($family in 'InterNetwork', 'InterNetworkV6') {
        $address = if ($family -eq 'InterNetwork') { '127.0.0.1' } else { '::1' }
        $client = $null
        try {
            # Конструктор бросает исключение, если IPv6 в системе выключен, — поэтому внутри try.
            $client = [System.Net.Sockets.TcpClient]::new([System.Net.Sockets.AddressFamily]::$family)
            if ($client.ConnectAsync($address, $Port).Wait(400) -and $client.Connected) { return $true }
        } catch { } finally { if ($client) { $client.Close() } }
    }
    return $false
}

function Test-DockerEngine {
    docker info --format '{{.ServerVersion}}' 1>$null 2>$null
    return ($LASTEXITCODE -eq 0)
}

function Import-DotEnv([string]$Path) {
    foreach ($line in Get-Content -LiteralPath $Path -Encoding UTF8) {
        if ($line -notmatch '^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') { continue }
        $name  = $Matches[1]
        $value = $Matches[2].Trim()
        if ($value -match '^"(.*)"$' -or $value -match "^'(.*)'$") { $value = $Matches[1] }
        else { $value = $value -replace '\s+#.*$', '' }
        if (-not [Environment]::GetEnvironmentVariable($name, 'Process')) {
            [Environment]::SetEnvironmentVariable($name, $value, 'Process')
        }
    }
}

Write-Host '=== avto05.ru: dev-окружение ===' -ForegroundColor Cyan

Step 1 'Docker Engine'
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { Fail 'docker не найден в PATH — установите Docker Desktop.' }
if (-not (Test-DockerEngine)) {
    $desktop = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
    if (-not (Test-Path -LiteralPath $desktop)) { Fail "Docker Engine не отвечает, Docker Desktop не найден: $desktop" }
    Write-Host '  Docker Engine не отвечает — запускаю Docker Desktop (жду до 3 мин)...'
    Start-Process -FilePath $desktop
    $deadline = (Get-Date).AddMinutes(3)
    while (-not (Test-DockerEngine)) {
        if ((Get-Date) -gt $deadline) { Fail 'Docker Engine не поднялся за 3 мин. Откройте Docker Desktop и посмотрите ошибку (после переноса на D: обычно виноват WSL).' }
        Start-Sleep -Seconds 3
    }
}
Ok "Docker Engine $(docker info --format '{{.ServerVersion}}' 2>$null)"

Step 2 'Infra-контейнеры (infra/compose/dev.yml)'
if (-not (Test-Path -LiteralPath $EnvFile)) { Fail ".env не найден ($EnvFile) — скопируйте .env.example." }
docker compose -f $Compose --env-file $EnvFile up -d
if ($LASTEXITCODE -ne 0) { Fail 'docker compose up завершился с ошибкой (вывод выше).' }
$deadline = (Get-Date).AddSeconds(90)
while ($true) {
    $health = docker inspect --format '{{.State.Health.Status}}' avto05-postgres 2>$null
    if ($health -eq 'healthy') { break }
    if ((Get-Date) -gt $deadline) { Fail "Postgres не стал healthy за 90 с (статус: $health). Логи: docker logs avto05-postgres" }
    Start-Sleep -Seconds 2
}
Ok 'Postgres healthy'
docker compose -f $Compose --env-file $EnvFile ps -a --format 'table {{.Name}}\t{{.Status}}'

Step 3 'Миграции (prisma migrate deploy)'
# pnpm --filter запускает prisma из packages/db, а .env лежит в корне — сама prisma его не найдёт.
Import-DotEnv $EnvFile
pnpm --filter '@avto05/db' migrate:deploy
if ($LASTEXITCODE -ne 0) { Fail 'prisma migrate deploy завершился с ошибкой (вывод выше).' }
Ok 'Схема БД актуальна'

# Запрос идёт через stdin: PowerShell 5.1 теряет вложенные двойные кавычки в аргументах нативных команд.
$raw = 'SELECT count(*) FROM "User";' | docker exec -i avto05-postgres sh -c 'psql -U $POSTGRES_USER -d $POSTGRES_DB -tAq' 2>$null
$users = 0
if (-not [int]::TryParse("$raw".Trim(), [ref]$users)) { Warn 'Не удалось посчитать пользователей в БД.' }
elseif ($users -eq 0) { Warn 'В БД нет пользователей — volume postgres-data, похоже, пуст (например, после переноса Docker). Засеять: pnpm --filter "@avto05/db" seed:dev' }
else { Ok "Данные на месте: пользователей $users" }

Step 4 'Prisma Client'
$devRunning = @($DevPorts | Where-Object { Test-Port $_ }).Count -gt 0
if ($devRunning) {
    # Работающие dev-серверы держат query_engine-windows.dll.node: generate упадёт с EPERM и снова намусорит *.tmp*.
    Warn 'dev-серверы уже работают — generate пропущен. Если меняли schema.prisma, остановите их и запустите скрипт снова.'
} else {
    pnpm --filter '@avto05/db' generate
    if ($LASTEXITCODE -ne 0) { Fail 'prisma generate завершился с ошибкой (вывод выше).' }
    Ok 'Prisma Client сгенерирован'
}
$clientDirs = Join-Path $Root 'node_modules\.pnpm\@prisma+client@*\node_modules\.prisma\client'
$stale = @(Get-ChildItem -Path $clientDirs -Filter 'query_engine-*.tmp*' -File -ErrorAction SilentlyContinue)
if ($stale.Count -gt 0) {
    $stale | Remove-Item -Force -ErrorAction SilentlyContinue
    $left = @($stale | Where-Object { Test-Path -LiteralPath $_.FullName }).Count
    Ok "Удалено временных файлов движка: $($stale.Count - $left)$(if ($left) { ", заблокировано: $left" })"
}

Step 5 'Dev-серверы (pnpm dev)'
if ($SkipDev) { Ok 'пропущено (-SkipDev)'; exit 0 }
if ($devRunning) {
    Ok 'уже работают'
} else {
    # Bypass нужен и новому окну: pnpm из npm/corepack — это pnpm.ps1, его режет ExecutionPolicy.
    Start-Process -FilePath 'powershell.exe' -WorkingDirectory $Root -ArgumentList '-NoExit', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', 'pnpm dev'
    Write-Host '  pnpm dev открыт в отдельном окне. Жду порты (до 3 мин — первая компиляция Next долгая)...'
    $deadline = (Get-Date).AddMinutes(3)
    do {
        Start-Sleep -Seconds 3
        $up = @($DevPorts | Where-Object { Test-Port $_ })
    } while ($up.Count -lt $DevPorts.Count -and (Get-Date) -lt $deadline)
    foreach ($port in $DevPorts) {
        if ($up -contains $port) { Ok "http://localhost:$port" } else { Warn "порт $port пока не отвечает — смотрите окно pnpm dev" }
    }
}
Write-Host ''
Write-Host 'Web http://localhost:3000 | Admin http://localhost:3001 | API http://localhost:4000' -ForegroundColor Cyan
