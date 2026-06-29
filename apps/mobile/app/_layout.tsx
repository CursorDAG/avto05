import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Linking from "expo-linking";
import { useEffect } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { NotificationsGate } from "../components/NotificationsGate";
import { handleIncomingUrl } from "../lib/deeplinks";
import { wrapApp } from "../lib/sentry";
import { SessionProvider, useSession } from "../lib/session";
import { palettes, useColorMode } from "../lib/theme";

function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <NotificationsGate>
          <RootChrome />
        </NotificationsGate>
      </SessionProvider>
    </SafeAreaProvider>
  );
}

function RootChrome() {
  const { resolved } = useColorMode();
  const themeColors = palettes[resolved];
  return (
    <>
      <StatusBar style={resolved === "dark" ? "light" : "dark"} />
      <RootStack />
      <DeepLinkGate />
      <View testID="root-theme" style={{ display: "none" }} accessible={false}>
        <View testID={`root-theme-${resolved}`} style={{ backgroundColor: themeColors.bg }} />
      </View>
    </>
  );
}

function DeepLinkGate() {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;

    void Linking.getInitialURL().then((url) => {
      if (!cancelled && url) handleIncomingUrl(url, router);
    });

    const sub = Linking.addEventListener("url", (event) => {
      handleIncomingUrl(event.url, router);
    });

    return () => {
      cancelled = true;
      sub.remove();
    };
  }, [router]);

  return null;
}

function RootStack() {
  const { isReady } = useSession();
  const { resolved } = useColorMode();
  const c = palettes[resolved];

  if (!isReady) {
    return (
      <View style={[styles.splash, { backgroundColor: c.bg }]} testID="root-splash">
        <ActivityIndicator color={c.brandRed} size="large" />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.bg },
        headerTitleStyle: { color: c.text },
        headerTintColor: c.brandRed,
        contentStyle: { backgroundColor: c.bg },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="auth/login" options={{ title: "Вход" }} />
      <Stack.Screen name="auth/register" options={{ title: "Регистрация" }} />
      <Stack.Screen name="auth/forgot" options={{ title: "Восстановление пароля" }} />
      <Stack.Screen name="listing/[shortId]" options={{ title: "Объявление" }} />
      <Stack.Screen name="settings/index" options={{ title: "Настройки" }} />
      <Stack.Screen name="settings/notifications" options={{ title: "Уведомления" }} />
      <Stack.Screen name="settings/appearance" options={{ title: "Внешний вид" }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});

export default wrapApp(RootLayout);
