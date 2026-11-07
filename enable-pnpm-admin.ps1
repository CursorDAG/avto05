# Enable pnpm via corepack (requires admin)
Write-Host "Enabling pnpm..." -ForegroundColor Yellow
corepack enable
corepack prepare pnpm@9.15.0 --activate
Write-Host "Done!" -ForegroundColor Green
