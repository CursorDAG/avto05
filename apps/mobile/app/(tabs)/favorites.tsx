import type { ListingListItem } from "@avto05/types";
import { useRouter } from "expo-router";
import { useCallback } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { ListingCard } from "../../components/ListingCard";
import { favoritesApi } from "../../lib/api/favorites";
import { useInfiniteList } from "../../lib/hooks/useInfiniteList";
import { useSession } from "../../lib/session";
import { colors, fontSize, radius, spacing } from "../../lib/theme";

export default function FavoritesScreen() {
  const router = useRouter();
  const { isAuthenticated, isReady } = useSession();

  const fetcher = useCallback((cursor?: string) => favoritesApi.list(cursor, 20), []);
  const { items, loading, refreshing, error, refresh, reload } = useInfiniteList<ListingListItem>(
    fetcher,
    [isAuthenticated],
  );

  if (!isReady) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.brandRed} />
      </View>
    );
  }

  if (!isAuthenticated) {
    return (
      <View style={styles.center} testID="favorites-empty">
        <Text style={styles.title}>Войдите, чтобы видеть избранное</Text>
        <Text style={styles.muted}>Сохраняйте интересные объявления в один тап.</Text>
        <Pressable
          onPress={() => router.push("/auth/login")}
          style={styles.cta}
          testID="favorites-login"
        >
          <Text style={styles.ctaText}>Войти</Text>
        </Pressable>
      </View>
    );
  }

  if (loading && items.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.brandRed} />
      </View>
    );
  }

  if (error && items.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error}</Text>
        <Pressable onPress={reload} style={styles.cta}>
          <Text style={styles.ctaText}>Повторить</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <FlatList
      testID="favorites-list"
      data={items}
      keyExtractor={(item: ListingListItem) => item.id}
      contentContainerStyle={styles.list}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brandRed} />
      }
      renderItem={({ item }: { item: ListingListItem }) => (
        <ListingCard
          item={item}
          testID={`fav-card-${item.shortId}`}
          onPress={() =>
            router.push({ pathname: "/listing/[shortId]", params: { shortId: item.shortId } })
          }
        />
      )}
      ListEmptyComponent={
        <View style={styles.center} testID="favorites-empty">
          <Text style={styles.title}>В избранном пусто</Text>
          <Text style={styles.muted}>Найдите авто и добавьте в избранное.</Text>
          <Pressable
            onPress={() => router.push("/(tabs)/search")}
            style={styles.cta}
            testID="favorites-empty-cta"
          >
            <Text style={styles.ctaText}>Найти авто</Text>
          </Pressable>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing[3], gap: spacing[3], flexGrow: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing[6], gap: spacing[2] },
  title: { fontSize: fontSize.lg, fontWeight: "700", color: colors.text, textAlign: "center" },
  muted: { fontSize: fontSize.sm, color: colors.mutedText, textAlign: "center" },
  error: { color: colors.danger, marginBottom: spacing[3] },
  cta: {
    marginTop: spacing[2],
    backgroundColor: colors.brandRed,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderRadius: radius.md,
  },
  ctaText: { color: colors.bg, fontWeight: "700" },
});
