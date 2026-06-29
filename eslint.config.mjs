// Root flat ESLint config — lint orchestrated per-package, root mostly delegates.
import baseConfig from '@avto05/config/eslint/base';

export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.next/**',
      '**/.turbo/**',
      '**/build/**',
      '**/coverage/**',
      '**/storybook-static/**',
      'pnpm-lock.yaml',
    ],
  },
  ...baseConfig,
];
