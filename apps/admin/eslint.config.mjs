import nextConfig from '@avto05/config/eslint/next';

export default [
  { ignores: ['node_modules/**', '.next/**', '.turbo/**', 'next-env.d.ts'] },
  ...nextConfig,
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },
];
