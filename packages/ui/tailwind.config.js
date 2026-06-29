/**
 * Tailwind config для самой UI-библиотеки (Storybook, локальная разработка).
 * Потребители (apps/web и т.д.) подключают пресет напрямую и задают свой content.
 */
const preset = require('./tailwind-preset');

/** @type {import('tailwindcss').Config} */
module.exports = {
  presets: [preset],
  content: [
    './src/**/*.{ts,tsx}',
    './.storybook/**/*.{ts,tsx}',
  ],
};
