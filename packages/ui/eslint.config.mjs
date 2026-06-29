import reactConfig from '@avto05/config/eslint/react';

export default [
  {
    ignores: ['node_modules/**', 'dist/**', 'storybook-static/**', '.turbo/**'],
  },
  ...reactConfig,
  {
    files: ['**/*.stories.tsx', '.storybook/**/*.{ts,tsx}'],
    rules: {
      'import/order': 'off',
      'react/jsx-no-undef': 'off',
      'jsx-a11y/label-has-associated-control': 'off',
    },
  },
  {
    files: ['**/*.js', '**/*.cjs'],
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
];
