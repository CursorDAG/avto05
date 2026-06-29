import { Link, Stack } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { t } from "../../lib/i18n";
import { fontSize, radius, spacing, useThemeColors } from "../../lib/theme";

type Item = { href: "/settings/notifications" | "/settings/appearance"; label: string };

const ITEMS: Item[] = [
  { href: "/settings/notifications", label: "Уведомления" },
  { href: "/settings/appearance", label: "Внешний вид" },
];

export default function SettingsIndexScreen() {
  const c = useThemeColors();
  return (
    <>
      <Stack.Screen options={{ title: t.settings.indexTitle }} />
      <ScrollView
        style={[styles.root, { backgroundColor: c.bg }]}
        contentContainerStyle={styles.content}
      >
        <View style={[styles.list, { borderColor: c.border }]} testID="settings-list">
          {ITEMS.map((item, idx) => {
            const isLast = idx === ITEMS.length - 1;
            return (
              <Link key={item.href} href={item.href} asChild>
                <Text
                  accessibilityRole="link"
                  testID={`settings-link-${item.href.replace("/settings/", "")}`}
                  style={[
                    styles.row,
                    {
                      color: c.text,
                      borderBottomColor: c.border,
                      borderBottomWidth: isLast ? 0 : 1,
                    },
                  ]}
                >
                  {item.label}
                </Text>
              </Link>
            );
          })}
        </View>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: spacing[6], gap: spacing[4] },
  list: {
    borderWidth: 1,
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  row: {
    fontSize: fontSize.base,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[4],
  },
});
