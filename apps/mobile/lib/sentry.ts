import type { ComponentType } from "react";
import Constants from "expo-constants";
import * as Sentry from "@sentry/react-native";

let initialized = false;

function resolveDsn(): string | null {
  const extra = (Constants.expoConfig?.extra ?? {}) as { sentryDsn?: string | null };
  const dsn = extra.sentryDsn;
  return typeof dsn === "string" && dsn.length > 0 ? dsn : null;
}

export function initSentry(): boolean {
  if (initialized) return true;
  const dsn = resolveDsn();
  if (!dsn) return false;

  Sentry.init({
    dsn,
    enableInExpoDevelopment: false,
    debug: __DEV__,
    tracesSampleRate: 0.1,
  });
  initialized = true;
  return true;
}

export function wrapApp<P extends object>(App: ComponentType<P>): ComponentType<P> {
  const ok = initSentry();
  if (!ok) return App;
  return Sentry.wrap(App);
}

export function captureException(error: unknown): void {
  if (!initialized) return;
  Sentry.captureException(error);
}
