/**
 * Tailwind preset for Avto05.ru — токены из docs/DESIGN_SYSTEM.md.
 * Подключение: `presets: [require('@avto05/config/tailwind-preset')]`.
 *
 * Правило проекта: arbitrary values (`bg-[#abc]`) запрещены — используйте только эти токены.
 */

// [brand] Акцент живёт в CSS-переменных, а не в хексах: палитра переключается
// атрибутом data-brand на <html> (см. globals.css приложений и preview в layout).
// brand.accent — новое имя, brand.red оставлен алиасом: в коде ~230 старых классов.
const brandAccent = {
  50: 'rgb(var(--brand-50) / <alpha-value>)',
  100: 'rgb(var(--brand-100) / <alpha-value>)',
  200: 'rgb(var(--brand-200) / <alpha-value>)',
  300: 'rgb(var(--brand-300) / <alpha-value>)',
  400: 'rgb(var(--brand-400) / <alpha-value>)',
  500: 'rgb(var(--brand-500) / <alpha-value>)',
  600: 'rgb(var(--brand-600) / <alpha-value>)',
  700: 'rgb(var(--brand-700) / <alpha-value>)',
  800: 'rgb(var(--brand-800) / <alpha-value>)',
  900: 'rgb(var(--brand-900) / <alpha-value>)',
};

/** @type {import('tailwindcss').Config} */
const preset = {
  content: [],
  theme: {
    screens: {
      sm: '640px',
      md: '768px',
      lg: '1024px',
      xl: '1280px',
      '2xl': '1440px',
    },
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      inherit: 'inherit',
      white: '#FFFFFF',
      black: '#000000',

      brand: {
        accent: brandAccent,
        red: brandAccent,
        silver: {
          50: '#F7F8FA',
          100: '#EDEFF3',
          200: '#DCE0E7',
          300: '#C0C5CC',
          400: '#9AA1AB',
          500: '#6E7683',
        },
        black: {
          800: '#1A1A1A',
          900: '#0A0A0A',
        },
      },

      // Альтернативная тема (цвета из нового логотипа)
      theme: {
        blue: {
          50: '#E6F3FB',
          100: '#CCE7F7',
          200: '#99CFEF',
          300: '#66B7E7',
          400: '#339FDF',
          500: '#0B6AB7', // основной синий из логотипа
          600: '#095591',
          700: '#07406C',
          800: '#052A48',
          900: '#021524',
        },
        red: {
          50: '#FCE7E9',
          100: '#F9CFD3',
          200: '#F39FA7',
          300: '#ED6F7B',
          400: '#E73F4F',
          500: '#C8102E', // основной красный из логотипа
          600: '#A00D25',
          700: '#780A1C',
          800: '#500712',
          900: '#280309',
        },
        green: {
          50: '#E6F5EC',
          100: '#CCEBD9',
          200: '#99D7B3',
          300: '#66C38D',
          400: '#33AF67',
          500: '#00843D', // основной зелёный из логотипа
          600: '#006A31',
          700: '#004F25',
          800: '#003518',
          900: '#001A0C',
        },
      },

      // Нейтрали тоже в переменных: тёплая «бумажная» шкала в новой теме,
      // холодная slate — в классической (?brand=classic).
      neutral: {
        0: '#FFFFFF',
        50: 'rgb(var(--neutral-50) / <alpha-value>)',
        100: 'rgb(var(--neutral-100) / <alpha-value>)',
        200: 'rgb(var(--neutral-200) / <alpha-value>)',
        300: 'rgb(var(--neutral-300) / <alpha-value>)',
        400: 'rgb(var(--neutral-400) / <alpha-value>)',
        500: 'rgb(var(--neutral-500) / <alpha-value>)',
        600: 'rgb(var(--neutral-600) / <alpha-value>)',
        700: 'rgb(var(--neutral-700) / <alpha-value>)',
        800: 'rgb(var(--neutral-800) / <alpha-value>)',
        900: 'rgb(var(--neutral-900) / <alpha-value>)',
      },

      // Шкалы взяты из Tailwind emerald/amber/red/blue, чтобы замена классов дефолтной палитры
      // (которые с этим пресетом не генерировались) не меняла вид. DEFAULT — прежнее одиночное
      // значение: на нём держатся `text-danger`, `bg-success/10` и т.п.
      success: {
        DEFAULT: '#10B981',
        50: '#ECFDF5',
        100: '#D1FAE5',
        200: '#A7F3D0',
        300: '#6EE7B7',
        400: '#34D399',
        500: '#10B981',
        600: '#059669',
        700: '#047857',
        800: '#065F46',
        900: '#064E3B',
      },
      warning: {
        DEFAULT: '#F59E0B',
        50: '#FFFBEB',
        100: '#FEF3C7',
        200: '#FDE68A',
        300: '#FCD34D',
        400: '#FBBF24',
        500: '#F59E0B',
        600: '#D97706',
        700: '#B45309',
        800: '#92400E',
        900: '#78350F',
      },
      danger: {
        DEFAULT: '#DC2626',
        50: '#FEF2F2',
        100: '#FEE2E2',
        200: '#FECACA',
        300: '#FCA5A5',
        400: '#F87171',
        500: '#EF4444',
        600: '#DC2626',
        700: '#B91C1C',
        800: '#991B1B',
        900: '#7F1D1D',
      },
      info: {
        DEFAULT: '#3B82F6',
        50: '#EFF6FF',
        100: '#DBEAFE',
        200: '#BFDBFE',
        300: '#93C5FD',
        400: '#60A5FA',
        500: '#3B82F6',
        600: '#2563EB',
        700: '#1D4ED8',
        800: '#1E40AF',
        900: '#1E3A8A',
      },
    },

    // Сверх 4px-сетки — только шаги с устойчивым назначением: 0.5/1.5/2.5 — отступы пилюль,
    // бейджей и чипов и узкие gap у иконок; 9 — высота компактных контролов (инпуты админки,
    // круглые icon-кнопки); 72 — ширина колонки фильтров/сайдбара и max-h выпадающих списков.
    // [contract-change 2026-10-30] Добавлены стандартные шаги, которые код уже
    // использовал, но они молча не применялись (логотип 28px, кнопки 44px,
    // полосы 56px, QR 112–192px). Без них Tailwind выкидывал классы целиком.
    spacing: {
      0: '0px',
      0.5: '2px',
      1: '4px',
      1.5: '6px',
      2: '8px',
      2.5: '10px',
      3: '12px',
      3.5: '14px',
      4: '16px',
      5: '20px',
      6: '24px',
      5.5: '22px', // иконки категорий, +40% к прежним 16px
      7: '28px',
      8: '32px',
      8.5: '34px', // иконки категорий, +40% к прежним 24px
      9: '36px',
      10: '40px',
      11: '44px',
      12: '48px',
      14: '56px',
      16: '64px',
      20: '80px',
      24: '96px',
      28: '112px',
      32: '128px',
      40: '160px',
      44: '176px',
      48: '192px',
      72: '288px',
      80: '320px',
      px: '1px',
    },

    borderRadius: {
      none: '0',
      sm: '6px',
      md: '10px',
      lg: '14px',
      xl: '20px',
      full: '9999px',
    },

    // Тени тёплые в новой теме (--shadow-rgb) и холодные в классической.
    boxShadow: {
      none: 'none',
      xs: '0 1px 2px rgb(var(--shadow-rgb) / 0.04)',
      sm: '0 2px 4px rgb(var(--shadow-rgb) / 0.06), 0 1px 2px rgb(var(--shadow-rgb) / 0.04)',
      md: '0 6px 16px rgb(var(--shadow-rgb) / 0.08)',
      lg: '0 12px 32px rgb(var(--shadow-rgb) / 0.10)',
      red: '0 8px 24px rgb(var(--brand-500) / 0.25)',
    },

    fontFamily: {
      sans: [
        'Inter',
        'InterVariable',
        'system-ui',
        '-apple-system',
        'Segoe UI',
        'Roboto',
        'sans-serif',
      ],
      mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
    },

    fontSize: {
      xs: ['12px', { lineHeight: '16px' }],
      sm: ['14px', { lineHeight: '20px' }],
      base: ['16px', { lineHeight: '24px' }],
      lg: ['18px', { lineHeight: '28px' }],
      xl: ['20px', { lineHeight: '28px' }],
      '2xl': ['24px', { lineHeight: '32px' }],
      '3xl': ['30px', { lineHeight: '36px' }],
      '4xl': ['36px', { lineHeight: '40px' }],
      '5xl': ['48px', { lineHeight: '52px' }],
    },

    fontWeight: {
      regular: '400',
      medium: '500',
      semibold: '600',
      bold: '700',
    },

    extend: {
      backgroundImage: {
        'silver-gradient': 'linear-gradient(135deg, #EDEFF3 0%, #C0C5CC 50%, #8E96A2 100%)',
        // Градиенты темы: значения в CSS-переменных, чтобы классический режим
        // возвращал плоские поверхности (?brand=classic).
        'brand-gradient': 'var(--brand-gradient)',
        'brand-gradient-hover': 'var(--brand-gradient-hover)',
        'accent-scarlet': 'var(--accent-scarlet)',
        'accent-emerald': 'var(--accent-emerald)',
        'accent-sky': 'var(--accent-sky)',
        'accent-lime': 'var(--accent-lime)',
        'hero-sky': 'var(--hero-sky)',
      },
      transitionDuration: {
        micro: '120ms',
        small: '200ms',
        medium: '320ms',
        large: '500ms',
      },
      transitionTimingFunction: {
        'out-quart': 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      maxWidth: {
        content: '1280px',
      },
      ringColor: {
        focus: 'rgb(var(--brand-500))',
      },
      ringOffsetWidth: {
        focus: '2px',
      },
      fontFeatureSettings: {
        tnum: '"tnum"',
      },
    },
  },
  plugins: [
    function tabularNumsUtility({ addUtilities }) {
      addUtilities({
        '.tnum': { fontFeatureSettings: '"tnum"' },
        '.font-numeric': { fontFeatureSettings: '"tnum"', fontVariantNumeric: 'tabular-nums' },
      });
    },
  ],
};

module.exports = preset;
