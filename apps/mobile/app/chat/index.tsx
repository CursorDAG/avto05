import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { ChatRow } from "../../components/ChatRow";
import { chatApi, type ConversationListItem } from "../../lib/api/chat";
import { useChatSocket } from "../../lib/hooks/useChatSocket";
import { t } from "../../lib/i18n";
import { colors, fontSize, spacing } from "../../lib/theme";

export default function ChatListScreen() {
  const router = useRouter();
  const [items, setItems] = useState<ConversationListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (opts: { refresh?: boolean } = {}) => {
    if (opts.refresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await chatApi.listConversations();
      setItems(res.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.chat.loadError);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useChatSocket({
    onConversationUpdated: () => {
      load({ refresh: true });
    },
    onMessageNew: () => {
      load({ refresh: true });
    },
  });

  const openConversation = useCallback(
    (id: string) => {
      router.push({ pathname: "/chat/[id]", params: { id } });
    },
    [router],
  );

  if (loading && items.length === 0) {
    return (
      <View style={styles.center} testID="chat-list-loading">
        <ActivityIndicator color={colors.brandRed} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={items}
        keyExtractor={(it) => it.id}
        testID="chat-list"
        renderItem={({ item }) => <ChatRow item={item} onPress={openConversation} />}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load({ refresh: true })}
            tintColor={colors.brandRed}
          />
        }
        ListEmptyComponent={
          <View style={styles.empty} testID="chat-list-empty">
            <Text style={styles.emptyTitle}>{t.chat.emptyTitle}</Text>
            <Text style={styles.emptyText}>{t.chat.emptyText}</Text>
          </View>
        }
        ListHeaderComponent={
          error ? (
            <View style={styles.errorBanner} testID="chat-list-error">
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null
        }
        contentContainerStyle={items.length === 0 ? styles.contentEmpty : undefined}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg },
  contentEmpty: { flexGrow: 1 },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing[6],
    gap: spacing[2],
  },
  emptyTitle: { fontSize: fontSize.lg, fontWeight: "600", color: colors.text },
  emptyText: { fontSize: fontSize.sm, color: colors.mutedText, textAlign: "center" },
  errorBanner: {
    backgroundColor: "#FEE2E2",
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
  },
  errorText: { color: colors.danger, fontSize: fontSize.sm },
});
