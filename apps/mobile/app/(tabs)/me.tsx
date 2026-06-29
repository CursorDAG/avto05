import { useRouter } from "expo-router";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from "react-native";

import { authApi } from "../../lib/api/auth";
import { clearTokens } from "../../lib/auth";
import { t } from "../../lib/i18n";
import { useSession } from "../../lib/session";
import { colors, fontSize, radius, spacing } from "../../lib/theme";

export default function MeScreen() {
  const router = useRouter();
  const { isReady, isAuthenticated, user, refreshMe } = useSession();

  if (!isReady) {
    return (
      <View style={styles.center} testID="me-loading">
        <ActivityIndicator color={colors.brandRed} />
      </View>
    );
  }

  if (!isAuthenticated || !user) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Войдите в аккаунт</Text>
        <Text style={styles.muted}>
          Чтобы публиковать объявления, добавлять в избранное и переписываться с продавцами.
        </Text>
        <Pressable
          style={styles.primaryBtn}
          onPress={() => router.push("/auth/login")}
          accessibilityRole="button"
          testID="me-login-cta"
        >
          <Text style={styles.primaryBtnText}>Войти</Text>
        </Pressable>
      </View>
    );
  }

  const onLogout = async () => {
    try {
      await authApi.logout();
    } finally {
      await clearTokens();
      await refreshMe();
      router.replace("/auth/login");
    }
  };

  const initial = (user.name ?? user.email ?? "?").trim().charAt(0).toUpperCase();

  return (
    <View style={styles.container}>
      <View style={styles.profileRow}>
        {user.avatarUrl ? (
          <Image
            source={{ uri: user.avatarUrl }}
            style={styles.avatar}
            accessibilityLabel="Аватар"
          />
        ) : (
          <View style={[styles.avatar, styles.avatarFallback]} accessibilityLabel="Аватар">
            <Text style={styles.avatarFallbackText}>{initial}</Text>
          </View>
        )}
        <View style={styles.profileInfo}>
          <Text style={styles.name} testID="me-name">
            {user.name?.trim() ? user.name : t.me.noName}
          </Text>
          <Text style={styles.muted} testID="me-email">
            {user.email}
          </Text>
          <Text style={styles.rating} testID="me-rating">
            {t.me.rating(user.rating ?? 0, user.reviewsCount ?? 0)}
          </Text>
        </View>
      </View>

      <View style={styles.divider} />

      <Pressable
        style={[styles.primaryBtn, styles.logoutBtn]}
        onPress={onLogout}
        accessibilityRole="button"
        testID="me-logout"
      >
        <Text style={styles.primaryBtnText}>{t.me.logout}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: spacing[6], gap: spacing[3] },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  title: { fontSize: fontSize["2xl"], fontWeight: "700", color: colors.text },
  muted: { fontSize: fontSize.sm, color: colors.mutedText },
  rating: { fontSize: fontSize.sm, color: colors.mutedText, marginTop: spacing[1] },
  name: { fontSize: fontSize.xl, fontWeight: "700", color: colors.text },
  profileRow: { flexDirection: "row", alignItems: "center", gap: spacing[4] },
  profileInfo: { flex: 1, gap: spacing[1] },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: radius.full,
    backgroundColor: colors.bgMuted,
  },
  avatarFallback: { alignItems: "center", justifyContent: "center" },
  avatarFallbackText: { color: colors.brandRed, fontSize: fontSize["2xl"], fontWeight: "700" },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing[3] },
  primaryBtn: {
    backgroundColor: colors.brandRed,
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[4],
    borderRadius: radius.md,
    alignItems: "center",
  },
  logoutBtn: { backgroundColor: colors.danger },
  primaryBtnText: { color: colors.bg, fontWeight: "600", fontSize: fontSize.base },
});
