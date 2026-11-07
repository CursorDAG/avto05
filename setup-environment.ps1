# Avto05.ru environment setup script
# Run after Node.js installation

Write-Host "=== Avto05.ru Environment Setup ===" -ForegroundColor Cyan

# 1. Check Node.js
Write-Host ""
Write-Host "[1/6] Checking Node.js..." -ForegroundColor Yellow
try {
    $nodeVersion = node --version
    Write-Host "OK Node.js installed: $nodeVersion" -ForegroundColor Green
} catch {
    Write-Host "ERROR Node.js not found." -ForegroundColor Red
    exit 1
}

# 2. Enable pnpm via corepack
Write-Host ""
Write-Host "[2/6] Enabling pnpm..." -ForegroundColor Yellow
try {
    corepack enable
    corepack prepare pnpm@9.15.0 --activate
    $pnpmVersion = pnpm --version
    Write-Host "OK pnpm enabled: $pnpmVersion" -ForegroundColor Green
} catch {
    Write-Host "ERROR Failed to enable pnpm: $_" -ForegroundColor Red
    exit 1
}

# 3. Install dependencies
Write-Host ""
Write-Host "[3/6] Installing monorepo dependencies..." -ForegroundColor Yellow
try {
    pnpm install
    Write-Host "OK Dependencies installed" -ForegroundColor Green
} catch {
    Write-Host "ERROR Failed to install dependencies: $_" -ForegroundColor Red
    exit 1
}

# 4. Check .env file
Write-Host ""
Write-Host "[4/6] Checking .env..." -ForegroundColor Yellow
if (Test-Path ".env") {
    Write-Host "OK .env file exists" -ForegroundColor Green
} else {
    Write-Host "Copying .env.example -> .env" -ForegroundColor Yellow
    Copy-Item ".env.example" ".env"
    Write-Host "OK .env file created" -ForegroundColor Green
}

# 5. Check Docker (optional)
Write-Host ""
Write-Host "[5/6] Checking Docker..." -ForegroundColor Yellow
try {
    $dockerVersion = docker --version
    Write-Host "OK Docker installed: $dockerVersion" -ForegroundColor Green
} catch {
    Write-Host "INFO Docker not installed (optional)" -ForegroundColor Yellow
}

# 6. Done
Write-Host ""
Write-Host "[6/6] Done!" -ForegroundColor Green
Write-Host ""
Write-Host "To start dev server:" -ForegroundColor Cyan
Write-Host "  cd apps\web" -ForegroundColor White
Write-Host "  pnpm dev" -ForegroundColor White
