const preset = require('@avto05/ui/tailwind-preset');

/** @type {import('tailwindcss').Config} */
module.exports = {
  presets: [preset],
  content: [
    './src/**/*.{ts,tsx}',
    '../../packages/ui/src/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        'theme-blue': {
          50: '#E6F3FB',
          100: '#CCE7F7',
          200: '#99CFEF',
          300: '#66B7E7',
          400: '#339FDF',
          500: '#0B6AB7', // Primary blue
          600: '#095591',
          700: '#07406D',
          800: '#052B48',
          900: '#021524',
        },
        'theme-red': {
          50: '#FCE8EB',
          100: '#F9D1D7',
          200: '#F3A3AF',
          300: '#ED7587',
          400: '#E7475F',
          500: '#C8102E', // Primary red
          600: '#A00D25',
          700: '#780A1C',
          800: '#500713',
          900: '#28030A',
        },
        'theme-green': {
          50: '#E6F5ED',
          100: '#CCEBDB',
          200: '#99D7B7',
          300: '#66C393',
          400: '#33AF6F',
          500: '#00843D', // Primary green
          600: '#006A31',
          700: '#004F25',
          800: '#003519',
          900: '#001A0C',
        },
      },
    },
  },
};
