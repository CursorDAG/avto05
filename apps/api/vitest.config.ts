import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // Captcha-тесты гоняют Redis-моки с таймерами и на нагруженной машине
    // упирались в дефолтные 5с (флейк при параллельном запуске с lint/typecheck).
    testTimeout: 15_000,
    include: ['src/**/*.spec.ts', 'test/**/*.spec.ts'],
    exclude: ['test/integration/**', 'node_modules/**', 'dist/**'],
    coverage: {
      reporter: ['text', 'lcov'],
    },
  },
});
