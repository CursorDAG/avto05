import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// [track-G] unplugin-swc — единственный путь, при котором Nest DI поднимается
// в vitest: esbuild не эмитит Reflect.metadata("design:paramtypes", ...)
// (esbuild #257), без этого AppModule с @Inject() + позиционными классами
// валится ещё до beforeAll (та же причина, что в dev-скрипте через
// @swc-node/register, см. AGENT_GUIDE 17a).
export default defineConfig({
  plugins: [
    swc.vite({
      jsc: {
        target: 'es2022',
        parser: { syntax: 'typescript', decorators: true },
        transform: { legacyDecorator: true, decoratorMetadata: true },
      },
      module: { type: 'es6' },
    }),
  ],
  test: {
    environment: 'node',
    include: ['test/integration/**/*.spec.ts'],
    testTimeout: 60_000,
    hookTimeout: 60_000,
    pool: 'forks',
    poolOptions: { forks: { singleFork: true } },
    fileParallel: false,
    sequence: { concurrent: false },
    setupFiles: ['test/integration/lib/setup-env.ts'],
  },
});
