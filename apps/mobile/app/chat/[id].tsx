import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { MessageBubble } from "../../components/MessageBubble";
import {
  chatApi,
  type ChatMessageItem,
  type ConversationListItem,
} from "../../lib/api/chat";
import { useChatSocket } from "../../lib/hooks/useChatSocket";
import { t } from "../../lib/i18n";
import { useSession } from "../../lib/session";
import { colors, fontSize, radius, spacing } from "../../lib/theme";

type PendingMessage = ChatMessageItem & { pending?: boolean; error?: boolean };

const TYPING_DEBOUNCE_MS = 500;

function makeClientId(): string {
  return `cli_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export default function ConversationScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const conversationId = typeof params.id === "string" ? params.id : "";
  const { user } = useSession();

  const [conversation, setConversation] = useState<ConversationListItem | null>(null);
  const [messages, setMessages] = useState<PendingMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingClearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { joinConversation, leaveConversation, emitTyping } = useChatSocket({
    onMessageNew: (payload) => {
      const msg = payload as ChatMessageItem | undefined;
      if (!msg || msg.conversationId !== conversationId) return;
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [msg, ...prev];
      });
      if (msg.authorId !== user?.id) {
        chatApi.markRead(conversationId).catch(() => undefined);
      }
    },
    onMessageRead: (payload) => {
      const p = payload as { conversationId: string; readerId: string; readAt: string } | undefined;
      if (!p || p.conversationId !== conversationId) return;
      if (p.readerId === user?.id) return;
      setMessages((prev) =>
        prev.map((m) => (m.authorId === user?.id && !m.readAt ? { ...m, readAt: p.readAt } : m)),
      );
    },
    onTyping: (payload) => {
      if (payload.conversationId !== conversationId) return;
      if (payload.userId === user?.id) return;
      setPeerTyping(payload.isTyping);
      if (typingClearTimer.current) clearTimeout(typingClearTimer.current);
      if (payload.isTyping) {
        typingClearTimer.current = setTimeout(() => setPeerTyping(false), 3_000);
      }
    },
  });

  const loadInitial = useCallback(async () => {
    if (!conversationId) return;
    setLoading(true);
    setError(null);
    try {
      const [conv, page] = await Promise.all([
        chatApi.getConversation(conversationId),
        chatApi.getMessages(conversationId),
      ]);
      setConversation(conv);
      setMessages(page.items);
      setNextCursor(page.page.nextCursor);
      if (page.items.length > 0) {
        chatApi.markRead(conversationId).catch(() => undefined);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t.chat.loadError);
    } finally {
      setLoading(false);
    }
  }, [conversationId]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (!conversationId) return;
    joinConversation(conversationId);
    return () => {
      leaveConversation(conversationId);
      if (typingTimer.current) clearTimeout(typingTimer.current);
      if (typingClearTimer.current) clearTimeout(typingClearTimer.current);
    };
  }, [conversationId, joinConversation, leaveConversation]);

  const loadMore = useCallback(async () => {
    if (!conversationId || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await chatApi.getMessages(conversationId, nextCursor);
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        const add = page.items.filter((m) => !seen.has(m.id));
        return [...prev, ...add];
      });
      setNextCursor(page.page.nextCursor);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.chat.loadError);
    } finally {
      setLoadingMore(false);
    }
  }, [conversationId, nextCursor, loadingMore]);

  const handleTextChange = useCallback(
    (value: string) => {
      setText(value);
      if (!conversationId) return;
      if (typingTimer.current) clearTimeout(typingTimer.current);
      emitTyping(conversationId, true);
      typingTimer.current = setTimeout(() => {
        emitTyping(conversationId, false);
      }, TYPING_DEBOUNCE_MS);
    },
    [conversationId, emitTyping],
  );

  const handleSend = useCallback(async () => {
    const trimmed = text.trim();
    if (!trimmed || sending || !conversationId || !user) return;
    const clientMessageId = makeClientId();
    const optimistic: PendingMessage = {
      id: clientMessageId,
      conversationId,
      authorId: user.id,
      body: trimmed,
      attachmentUrls: [],
      systemType: null,
      flaggedPii: false,
      readAt: null,
      createdAt: new Date().toISOString(),
      pending: true,
    };
    setMessages((prev) => [optimistic, ...prev]);
    setText("");
    setSending(true);
    try {
      const saved = await chatApi.sendMessage(conversationId, {
        body: trimmed,
        clientMessageId,
      });
      setMessages((prev) => prev.map((m) => (m.id === clientMessageId ? saved : m)));
    } catch (e) {
      setMessages((prev) =>
        prev.map((m) => (m.id === clientMessageId ? { ...m, pending: false, error: true } : m)),
      );
      setError(e instanceof Error ? e.message : t.chat.sendError);
    } finally {
      setSending(false);
    }
  }, [text, sending, conversationId, user]);

  const canSend = text.trim().length > 0 && !sending;

  const headerName = useMemo(() => {
    return conversation?.counterpartName ?? t.chat.anonymous;
  }, [conversation]);

  if (loading) {
    return (
      <View style={styles.center} testID="chat-conversation-loading">
        <ActivityIndicator color={colors.brandRed} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          style={styles.headerBack}
          testID="chat-header-back"
        >
          <Text style={styles.headerBackText}>←</Text>
        </Pressable>
        <View style={styles.headerBody}>
          <Text style={styles.headerName} numberOfLines={1}>
            {headerName}
          </Text>
          {peerTyping ? (
            <Text style={styles.typing} testID="chat-typing">
              {t.chat.typing}
            </Text>
          ) : conversation?.listingTitle ? (
            <Text style={styles.sub} numberOfLines={1}>
              {conversation.listingTitle}
            </Text>
          ) : null}
        </View>
      </View>

      {error ? (
        <View style={styles.errorBanner} testID="chat-conversation-error">
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      <FlatList
        testID="chat-messages"
        data={messages}
        inverted
        keyExtractor={(m) => m.id}
        renderItem={({ item }) => (
          <MessageBubble message={item} isOwn={item.authorId === user?.id} />
        )}
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        contentContainerStyle={styles.listContent}
        ListFooterComponent={
          loadingMore ? (
            <View style={styles.more}>
              <ActivityIndicator color={colors.mutedText} />
            </View>
          ) : null
        }
      />

      <View style={styles.inputBar}>
        <TextInput
          testID="chat-input"
          style={styles.input}
          value={text}
          onChangeText={handleTextChange}
          placeholder={t.chat.inputPlaceholder}
          placeholderTextColor={colors.mutedText}
          multiline
          accessibilityLabel={t.chat.inputPlaceholder}
        />
        <Pressable
          onPress={handleSend}
          disabled={!canSend}
          accessibilityRole="button"
          testID="chat-send"
          style={[styles.sendBtn, !canSend && styles.sendBtnDisabled]}
        >
          <Text style={styles.sendBtnText}>{t.chat.send}</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[3],
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing[2],
    backgroundColor: colors.bg,
  },
  headerBack: { paddingHorizontal: spacing[2], paddingVertical: spacing[1] },
  headerBackText: { fontSize: fontSize.xl, color: colors.text },
  headerBody: { flex: 1 },
  headerName: { fontSize: fontSize.base, fontWeight: "600", color: colors.text },
  sub: { fontSize: fontSize.xs, color: colors.mutedText },
  typing: { fontSize: fontSize.xs, color: colors.brandRed },
  listContent: { paddingVertical: spacing[2] },
  more: { paddingVertical: spacing[3], alignItems: "center" },
  inputBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    gap: spacing[2],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.bg,
  },
  input: {
    flex: 1,
    maxHeight: 120,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    fontSize: fontSize.base,
    color: colors.text,
    backgroundColor: colors.bgMuted,
    borderRadius: radius.lg,
  },
  sendBtn: {
    backgroundColor: colors.brandRed,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderRadius: radius.md,
  },
  sendBtnDisabled: { opacity: 0.4 },
  sendBtnText: { color: colors.bg, fontWeight: "600", fontSize: fontSize.sm },
  errorBanner: { backgroundColor: "#FEE2E2", paddingHorizontal: spacing[4], paddingVertical: spacing[2] },
  errorText: { color: colors.danger, fontSize: fontSize.sm },
});
