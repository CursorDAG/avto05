import { defineConfig, devices } from '@playwright/test';

// E2E-тесты трека A. Требуют поднятого dev-стека:
//   docker compose -f infra/compose/dev.yml up -d
//   pnpm --filter @avto05/api dev
//   pnpm --filter @avto05/web dev
// CI-интеграция — задача оркестратора при сведении фазы 1.
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  retries: 0,
  reporter: 'list',
  use: {
    // Локальный стек: web 3100, admin 3001, api 4000 (см. RUNBOOK).
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3100',
    trace: 'on-first-retry',
    // Системный Chrome: не требует `playwright install` в окружении.
    channel: 'chrome',
    // PWA service worker может отдать закэшированный ответ вместо страницы
    // и делает визуальные прогоны нестабильными.
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
});
