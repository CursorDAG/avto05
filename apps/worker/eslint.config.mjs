import baseConfig from '@avto05/config/eslint/base';

export default [
  {
    ignores: ['node_modules/**', 'dist/**', '.turbo/**'],
  },
  ...baseConfig,
  {
    files: ['src/**/*.ts'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },
];
