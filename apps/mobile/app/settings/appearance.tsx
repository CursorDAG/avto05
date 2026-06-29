import { Stack } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { t } from "../../lib/i18n";
import {
  fontSize,
  radius,
  spacing,
  useColorMode,
  useThemeColors,
  type ColorMode,
} from "../../lib/theme";

const OPTIONS: ColorMode[] = ["light", "dark", "system"];

export default function AppearanceScreen() {
  const { override, setOverride, isReady } = useColorMode();
  const c = useThemeColors();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<ColorMode | null>(null);

  const onSelect = async (mode: ColorMode) => {
    if (!isReady) return;
    setError(null);
    setPending(mode);
    try {
      await setOverride(mode);
    } catch {
      setError(t.appearance.saveError);
    } finally {
      setPending(null);
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: t.appearance.title }} />
      <ScrollView
        style={[styles.root, { backgroundColor: c.bg }]}
        contentContainerStyle={styles.content}
      >
        <Text style={[styles.subtitle, { color: c.mutedText }]}>{t.appearance.subtitle}</Text>

        <View style={[styles.list, { borderColor: c.border }]} testID="appearance-list">
          {OPTIONS.map((mode, idx) => {
            const selected = override === mode;
            const isLast = idx === OPTIONS.length - 1;
            return (
              <Pressable
                key={mode}
                testID={`appearance-option-${mode}`}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                disabled={pending !== null}
                onPress={() => void onSelect(mode)}
                style={[
                  styles.row,
                  { borderBottomColor: c.border, borderBottomWidth: isLast ? 0 : 1 },
                ]}
              >
                <Text style={[styles.rowLabel, { color: c.text }]}>{t.theme[mode]}</Text>
                <View
                  style={[
                    styles.radio,
                    { borderColor: selected ? c.brandRed : c.border },
                  ]}
                >
                  {selected ? (
                    <View style={[styles.radioInner, { backgroundColor: c.brandRed }]} />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        {error ? (
          <Text style={[styles.error, { color: c.danger }]} testID="appearance-error">
            {error}
          </Text>
        ) : null}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: spacing[6], gap: spacing[4] },
  subtitle: { fontSize: fontSize.sm },
  list: {
    borderWidth: 1,
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[4],
  },
  rowLabel: { fontSize: fontSize.base, flex: 1, paddingRight: spacing[3] },
  radio: {
    width: 22,
    height: 22,
    borderWidth: 2,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  radioInner: {
    width: 12,
    height: 12,
    borderRadius: radius.full,
  },
  error: { fontSize: fontSize.sm },
});
