import { Stack } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";

import {
  notificationsApi,
  type NotificationPreference,
  type UpdateNotificationPreference,
} from "../../lib/api/notifications";
import { t } from "../../lib/i18n";
import { colors, fontSize, radius, spacing } from "../../lib/theme";

type Channel = "push" | "email" | "telegram" | "sms";

const CHANNEL_ORDER: Channel[] = ["push", "email", "telegram", "sms"];

export default function NotificationsSettingsScreen() {
  const [prefs, setPrefs] = useState<NotificationPreference | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<Channel | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await notificationsApi.getPreferences();
      setPrefs(data);
    } catch {
      setError(t.settings.loadError);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const onToggle = async (key: Channel, next: boolean) => {
    if (!prefs) return;
    const previous = prefs;
    setPrefs({ ...prefs, [key]: next });
    setSavingKey(key);
    setError(null);
    try {
      const patch: UpdateNotificationPreference = { [key]: next };
      const updated = await notificationsApi.updatePreferences(patch);
      setPrefs(updated);
    } catch {
      setPrefs(previous);
      setError(t.settings.saveError);
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: t.settings.notificationsTitle }} />
      <ScrollView style={styles.root} contentContainerStyle={styles.content}>
        <Text style={styles.subtitle}>{t.settings.notificationsSubtitle}</Text>

        {loading ? (
          <View style={styles.center} testID="notif-loading">
            <ActivityIndicator color={colors.brandRed} />
            <Text style={styles.muted}>{t.settings.loading}</Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorBox} testID="notif-error">
            <Text style={styles.errorText}>{error}</Text>
            <Pressable
              style={styles.retryBtn}
              onPress={() => void load()}
              accessibilityRole="button"
              testID="notif-retry"
            >
              <Text style={styles.retryText}>{t.settings.retry}</Text>
            </Pressable>
          </View>
        ) : null}

        {prefs ? (
          <View style={styles.list} testID="notif-list">
            {CHANNEL_ORDER.map((key) => (
              <View key={key} style={styles.row}>
                <Text style={styles.rowLabel}>{t.notifications.channels[key]}</Text>
                <Switch
                  testID={`notif-toggle-${key}`}
                  value={prefs[key]}
                  onValueChange={(v) => void onToggle(key, v)}
                  disabled={savingKey !== null}
                  trackColor={{ true: colors.brandRed, false: colors.border }}
                />
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing[6], gap: spacing[4] },
  subtitle: { color: colors.mutedText, fontSize: fontSize.sm },
  center: { alignItems: "center", gap: spacing[2], paddingVertical: spacing[6] },
  muted: { color: colors.mutedText, fontSize: fontSize.sm },
  list: {
    backgroundColor: colors.bg,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowLabel: { color: colors.text, fontSize: fontSize.base, flex: 1, paddingRight: spacing[3] },
  errorBox: {
    backgroundColor: "#FEF2F2",
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing[3],
    gap: spacing[2],
  },
  errorText: { color: colors.danger, fontSize: fontSize.sm },
  retryBtn: {
    alignSelf: "flex-start",
    backgroundColor: colors.brandRed,
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[4],
    borderRadius: radius.md,
  },
  retryText: { color: colors.bg, fontWeight: "600", fontSize: fontSize.sm },
});
