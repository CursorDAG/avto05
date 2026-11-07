import type { ExpoConfig } from "expo/config";

const config: ExpoConfig = {
  name: "Avto05",
  slug: "avto05",
  version: "0.1.0",
  orientation: "portrait",
  scheme: "avto05",
  userInterfaceStyle: "automatic",
  newArchEnabled: true,
  icon: "./assets/icon.png",
  splash: {
    image: "./assets/splash.png",
    resizeMode: "contain",
    backgroundColor: "#034378",
  },
  assetBundlePatterns: ["**/*"],
  ios: {
    bundleIdentifier: "ru.avto05.mobile",
    supportsTablet: false,
    associatedDomains: ["applinks:avto05.ru", "applinks:www.avto05.ru"],
  },
  android: {
    package: "ru.avto05.mobile",
    adaptiveIcon: {
      foregroundImage: "./assets/adaptive-icon.png",
      backgroundColor: "#034378",
    },
    intentFilters: [
      {
        action: "VIEW",
        autoVerify: true,
        data: [
          { scheme: "https", host: "avto05.ru", pathPrefix: "/listing" },
          { scheme: "https", host: "avto05.ru", pathPrefix: "/chat" },
          { scheme: "https", host: "avto05.ru", pathPrefix: "/search" },
          { scheme: "https", host: "www.avto05.ru", pathPrefix: "/listing" },
          { scheme: "https", host: "www.avto05.ru", pathPrefix: "/chat" },
          { scheme: "https", host: "www.avto05.ru", pathPrefix: "/search" },
        ],
        category: ["BROWSABLE", "DEFAULT"],
      },
    ],
  },
  plugins: ["expo-router", "expo-secure-store"],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://localhost:4000/v1",
    sentryDsn: process.env.SENTRY_DSN_MOBILE ?? null,
  },
};

export default config;

