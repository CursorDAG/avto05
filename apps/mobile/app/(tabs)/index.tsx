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
import { listingsApi } from "../../lib/api/listings";
import { useInfiniteList } from "../../lib/hooks/useInfiniteList";
import { colors, fontSize, radius, spacing } from "../../lib/theme";

export default function HomeScreen() {
  const router = useRouter();

  const fetcher = useCallback(
    (cursor?: string) => listingsApi.list({ cursor, limit: 20, sort: "PUBLISHED_DESC" }),
    [],
  );

  const { items, loading, refreshing, loadingMore, hasMore, error, refresh, loadMore, reload } =
    useInfiniteList<ListingListItem>(fetcher, []);

  if (loading && items.length === 0) {
    return (
      <View style={styles.center} testID="feed-loading">
        <ActivityIndicator color={colors.brandRed} />
      </View>
    );
  }

  if (error && items.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error}</Text>
        <Pressable onPress={reload} style={styles.retry}>
          <Text style={styles.retryText}>Повторить</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <FlatList
      testID="feed-list"
      data={items}
      keyExtractor={(item: ListingListItem) => item.id}
      contentContainerStyle={styles.list}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          tintColor={colors.brandRed}
          testID="feed-refresh"
        />
      }
      renderItem={({ item }: { item: ListingListItem }) => (
        <ListingCard
          item={item}
          testID={`feed-card-${item.shortId}`}
          onPress={() =>
            router.push({ pathname: "/listing/[shortId]", params: { shortId: item.shortId } })
          }
        />
      )}
      onEndReached={() => {
        if (hasMore && !loadingMore) loadMore();
      }}
      onEndReachedThreshold={0.4}
      ListFooterComponent={
        loadingMore ? (
          <View style={styles.footer}>
            <ActivityIndicator color={colors.brandRed} />
          </View>
        ) : null
      }
      ListEmptyComponent={
        <View style={styles.center} testID="feed-empty">
          <Text style={styles.muted}>Объявлений пока нет</Text>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing[4] },
  list: { padding: spacing[3], gap: spacing[3], flexGrow: 1 },
  footer: { paddingVertical: spacing[3], alignItems: "center" },
  muted: { fontSize: fontSize.sm, color: colors.mutedText },
  error: { color: colors.danger, marginBottom: spacing[3] },
  retry: {
    backgroundColor: colors.brandRed,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
    borderRadius: radius.md,
  },
  retryText: { color: colors.bg, fontWeight: "600" },
});
