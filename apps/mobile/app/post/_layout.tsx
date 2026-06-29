import { Stack } from "expo-router";
import { useEffect } from "react";

import { hydratePostDraft } from "../../lib/state/postDraft";
import { colors } from "../../lib/theme";

export default function PostLayout() {
  useEffect(() => {
    void hydratePostDraft();
  }, []);

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTitleStyle: { color: colors.text },
        headerTintColor: colors.brandRed,
      }}
    >
      <Stack.Screen name="index" options={{ title: "Объявление" }} />
      <Stack.Screen name="details" options={{ title: "Характеристики" }} />
      <Stack.Screen name="photos" options={{ title: "Фото" }} />
      <Stack.Screen name="description" options={{ title: "Описание" }} />
      <Stack.Screen name="preview" options={{ title: "Превью" }} />
    </Stack>
  );
}
