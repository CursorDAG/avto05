#!/usr/bin/env pwsh
# Разведка production окружения для деплоя avto05.ru
# Запуск: pwsh -File scripts/deploy-recon.ps1

$ErrorActionPreference = 'Stop'

Write-Host "=== Avto05 Production Reconnaissance ===" -ForegroundColor Cyan
Write-Host ""

if (-not (Test-Path D:\www\masterdoc\server-credentials.ps1)) {
    Write-Host "[X] D:\www\masterdoc\server-credentials.ps1 не найден" -ForegroundColor Red
    exit 1
}

. D:\www\masterdoc\server-credentials.ps1

function Ssh([string]$Cmd) {
    Invoke-ServerSsh 194.58.114.184 $Cmd
}

Write-Host "[1/6] Базовая информация хоста" -ForegroundColor Yellow
Ssh "hostname && uname -a && whoami"

Write-Host ""
Write-Host "[2/6] Поиск существующих checkout avto05" -ForegroundColor Yellow
Ssh "find /root /opt /var/www /home -maxdepth 3 -name 'avto05.ru' -o -name 'avto05' 2>/dev/null | head -10"

Write-Host ""
Write-Host "[3/6] Docker доступен?" -ForegroundColor Yellow
Ssh "docker --version 2>/dev/null && docker compose version 2>/dev/null || echo 'Docker не установлен'"

Write-Host ""
Write-Host "[4/6] Запущенные контейнеры avto05" -ForegroundColor Yellow
Ssh "docker ps -a --filter 'name=avto05' --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}' 2>/dev/null || echo 'Нет запущенных контейнеров avto05'"

Write-Host ""
Write-Host "[5/6] Git репозитории в /opt и /root" -ForegroundColor Yellow
Ssh "find /opt /root -maxdepth 3 -name '.git' -type d 2>/dev/null | sed 's|/.git||' | head -5"

Write-Host ""
Write-Host "[6/6] Nginx виртуальные хосты avto05" -ForegroundColor Yellow
Ssh "grep -l 'avto05' /etc/nginx/sites-enabled/* /etc/nginx/conf.d/* 2>/dev/null | head -3"

Write-Host ""
Write-Host "=== Результат ===" -ForegroundColor Cyan
Write-Host "Проверь вывод выше и определи:" -ForegroundColor White
Write-Host "  - Путь к существующему checkout (DEPLOY_PATH)" -ForegroundColor Gray
Write-Host "  - Есть ли docker compose и запущенные контейнеры" -ForegroundColor Gray
Write-Host "  - Nginx проксирует avto05.ru на localhost:3000?" -ForegroundColor Gray
Write-Host ""
