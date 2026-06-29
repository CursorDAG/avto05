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
      // NestJS DI relies on `emitDecoratorMetadata`, which needs runtime
      // (value) imports for injected class types — type-only imports erase
      // the metadata and break DI resolution.
      '@typescript-eslint/consistent-type-imports': 'off',
    },
  },
];
