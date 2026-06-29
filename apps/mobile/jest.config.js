// babel-preset-expo инлайнит EXPO_PUBLIC_* в transform-time. Выставляем здесь,
// чтобы значение попало в каждый jest-worker до начала babel-трансформов.
process.env.EXPO_PUBLIC_API_BASE_URL = "https://test.api/v1";

module.exports = {
  preset: "jest-expo",
  testMatch: ["**/__tests__/**/*.test.(ts|tsx)"],
  setupFiles: ["<rootDir>/jest.setup.js"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/$1",
    // Validators в монорепе используют ESM-style ".js" suffix в относительных
    // импортах (TS NodeNext). Jest+ts-jest не понимают такие пути для .ts-файлов
    // → срезаем суффикс на уровне резолвера.
    "^(\\.{1,2}/.*)\\.js$": "$1",
  },
  transformIgnorePatterns: [
    "node_modules/(?!(?:\\.pnpm/)?((jest-)?react-native|@react-native(-community)?|@react-native\\+|@react-navigation|expo(nent)?|@expo(nent)?/.*|expo-modules-core|@unimodules|unimodules|sentry-expo|native-base|@sentry/.*|react-native-reanimated|react-native-safe-area-context|react-native-screens|react-native-svg|react-native-gesture-handler))",
  ],
};
