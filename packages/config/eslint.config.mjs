// Локальный ESLint config для самого пакета — импортируем base напрямую,
// чтобы не зависеть от self-resolve "@avto05/config".
import baseConfig from './eslint/base.js';

export default [
  {
    ignores: ['node_modules/**', 'dist/**'],
  },
  ...baseConfig,
];
