/**
 * Re-export Tailwind preset, чтобы потребители UI могли подключать пресет
 * напрямую из @avto05/ui (источник токенов — packages/config).
 *
 * Использование:
 *   const preset = require('@avto05/ui/tailwind-preset');
 *   module.exports = { presets: [preset], content: [...] };
 */
const preset = require('@avto05/config/tailwind-preset');
module.exports = preset;
