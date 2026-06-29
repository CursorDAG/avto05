import reactConfig from "../../packages/config/eslint/react.js";

export default [
  {
    ignores: [
      "node_modules/**",
      ".expo/**",
      ".turbo/**",
      "dist/**",
      "build/**",
      "android/**",
      "ios/**",
      "babel.config.js",
      "metro.config.js",
    ],
  },
  ...reactConfig,
  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      "jsx-a11y/no-autofocus": "off",
      "jsx-a11y/anchor-is-valid": "off",
      "jsx-a11y/click-events-have-key-events": "off",
      "jsx-a11y/no-static-element-interactions": "off",
      "react/no-unescaped-entities": "off",
      "import/order": "off",
      "import/no-unresolved": "off",
      "@typescript-eslint/no-explicit-any": "off",
    },
  },
];
