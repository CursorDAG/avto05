import * as Application from "expo-application";
import Constants from "expo-constants";
import { useRouter } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { useEffect, useRef } from "react";
import { Platform } from "react-native";

import { devicesApi } from "../api/devices";
import { registerForPush, setupNotificationHandler, subscribeToNotificationResponse } from "../push";
import { useSession } from "../session";

const DEVICE_ID_KEY = "avto05.deviceId";
const PUSH_TOKEN_KEY = "avto05.pushToken";
const REGISTERED_FLAG_KEY = "avto05.pushRegistered";

function resolvePlatform(): "IOS" | "ANDROID" | "WEB" {
  if (Platform.OS === "ios") return "IOS";
  if (Platform.OS === "android") return "ANDROID";
  return "WEB";
}

function resolveAppVersion(): string | undefined {
  const native = Application.nativeApplicationVersion;
  if (native) return native;
  return (Constants.expoConfig?.version as string | undefined) ?? undefined;
}

export function usePushRegistration(): void {
  const { user } = useSession();
  const router = useRouter();
  const inFlightRef = useRef(false);

  useEffect(() => {
    setupNotificationHandler();
    const unsubscribe = subscribeToNotificationResponse((data) => {
      const url = typeof data.url === "string" ? data.url : null;
      if (url) {
        router.push(url as never);
      }
    });
    return unsubscribe;
  }, [router]);

  useEffect(() => {
    let cancelled = false;

    async function registerFlow() {
      if (!user || inFlightRef.current) return;
      const flag = await SecureStore.getItemAsync(REGISTERED_FLAG_KEY);
      if (flag === "1") return;
      inFlightRef.current = true;
      try {
        const token = await registerForPush();
        if (cancelled || !token) return;
        const device = await devicesApi.register({
          platform: resolvePlatform(),
          token,
          appVersion: resolveAppVersion(),
        });
        if (cancelled) return;
        await SecureStore.setItemAsync(DEVICE_ID_KEY, device.id);
        await SecureStore.setItemAsync(PUSH_TOKEN_KEY, token);
        await SecureStore.setItemAsync(REGISTERED_FLAG_KEY, "1");
      } catch {
        // тихо: при следующем запуске попробуем снова
      } finally {
        inFlightRef.current = false;
      }
    }

    async function unregisterFlow() {
      const deviceId = await SecureStore.getItemAsync(DEVICE_ID_KEY);
      if (deviceId) {
        try {
          await devicesApi.unregister(deviceId);
        } catch {
          // игнорируем — токен может быть уже невалиден
        }
      }
      await SecureStore.deleteItemAsync(DEVICE_ID_KEY);
      await SecureStore.deleteItemAsync(PUSH_TOKEN_KEY);
      await SecureStore.deleteItemAsync(REGISTERED_FLAG_KEY);
    }

    if (user) {
      void registerFlow();
    } else {
      void unregisterFlow();
    }

    return () => {
      cancelled = true;
    };
  }, [user]);
}
