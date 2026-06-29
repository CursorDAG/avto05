import { Tabs, useRouter } from "expo-router";

import { colors } from "../../lib/theme";

export default function TabsLayout() {
  const router = useRouter();
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.brandRed,
        tabBarInactiveTintColor: colors.mutedText,
        tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.border },
        headerStyle: { backgroundColor: colors.bg },
        headerTitleStyle: { color: colors.text },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Главная" }} />
      <Tabs.Screen name="search" options={{ title: "Поиск" }} />
      <Tabs.Screen
        name="post"
        options={{ title: "Разместить", tabBarLabel: "+ Разместить" }}
        listeners={{
          tabPress: (e) => {
            e.preventDefault();
            router.push("/post");
          },
        }}
      />
      <Tabs.Screen name="favorites" options={{ title: "Избранное" }} />
      <Tabs.Screen name="me" options={{ title: "Профиль" }} />
    </Tabs>
  );
}
