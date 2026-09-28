/**
 * Tailwind preset for Avto05.ru — токены из docs/DESIGN_SYSTEM.md.
 * Подключение: `presets: [require('@avto05/config/tailwind-preset')]`.
 *
 * Правило проекта: arbitrary values (`bg-[#abc]`) запрещены — используйте только эти токены.
 */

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
        red: {
          50: '#FFF1F2',
          100: '#FFE0E3',
          200: '#FFC2C8',
          400: '#F36571',
          500: '#E11D2B',
          600: '#C8121F',
          700: '#A30D18',
          900: '#4F0710',
        },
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

      neutral: {
        0: '#FFFFFF',
        50: '#F8FAFC',
        100: '#F1F5F9',
        200: '#E2E8F0',
        300: '#CBD5E1',
        400: '#94A3B8',
        500: '#64748B',
        600: '#475569',
        700: '#334155',
        800: '#1E293B',
        900: '#0F172A',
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
    spacing: {
      0: '0px',
      0.5: '2px',
      1: '4px',
      1.5: '6px',
      2: '8px',
      2.5: '10px',
      3: '12px',
      4: '16px',
      5: '20px',
      6: '24px',
      8: '32px',
      9: '36px',
      10: '40px',
      12: '48px',
      16: '64px',
      20: '80px',
      24: '96px',
      72: '288px',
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

    boxShadow: {
      none: 'none',
      xs: '0 1px 2px rgba(15,23,42,0.04)',
      sm: '0 2px 4px rgba(15,23,42,0.06), 0 1px 2px rgba(15,23,42,0.04)',
      md: '0 6px 16px rgba(15,23,42,0.08)',
      lg: '0 12px 32px rgba(15,23,42,0.10)',
      red: '0 8px 24px rgba(225,29,43,0.25)',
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
        focus: '#E11D2B',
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
