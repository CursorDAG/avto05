import { defineConfig, devices } from '@playwright/test';

// E2E-тесты трека A. Требуют поднятого dev-стека:
//   docker compose -f infra/compose/dev.yml up -d
//   pnpm --filter @avto05/api dev
//   pnpm --filter @avto05/web dev
// CI-интеграция — задача оркестратора при сведении фазы 1.
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: false,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
});
