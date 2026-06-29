import { StyleSheet, Text, View } from "react-native";

import type { ChatMessageItem } from "../lib/api/chat";
import { colors, fontSize, radius, spacing } from "../lib/theme";

export interface MessageBubbleProps {
  message: ChatMessageItem & { pending?: boolean; error?: boolean };
  isOwn: boolean;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function MessageBubble({ message, isOwn }: MessageBubbleProps) {
  if (message.systemType) {
    return (
      <View style={styles.systemWrap} testID={`chat-message-${message.id}`}>
        <Text style={styles.systemText}>{message.body}</Text>
      </View>
    );
  }

  return (
    <View
      style={[styles.wrap, isOwn ? styles.wrapOwn : styles.wrapOther]}
      testID={`chat-message-${message.id}`}
    >
      <View style={[styles.bubble, isOwn ? styles.bubbleOwn : styles.bubbleOther]}>
        <Text style={[styles.body, isOwn ? styles.bodyOwn : styles.bodyOther]}>
          {message.body}
        </Text>
        <View style={styles.metaRow}>
          <Text style={[styles.meta, isOwn ? styles.metaOwn : styles.metaOther]}>
            {formatTime(message.createdAt)}
          </Text>
          {isOwn && message.pending ? (
            <Text style={[styles.meta, styles.metaOwn]} testID={`chat-message-${message.id}-pending`}>
              ⏳
            </Text>
          ) : null}
          {isOwn && message.error ? (
            <Text style={[styles.meta, styles.metaError]} testID={`chat-message-${message.id}-error`}>
              ⚠︎
            </Text>
          ) : null}
          {isOwn && !message.pending && !message.error && message.readAt ? (
            <Text style={[styles.meta, styles.metaOwn]} testID={`chat-message-${message.id}-read`}>
              ✓✓
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing[4], paddingVertical: spacing[1], flexDirection: "row" },
  wrapOwn: { justifyContent: "flex-end" },
  wrapOther: { justifyContent: "flex-start" },
  bubble: {
    maxWidth: "82%",
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radius.lg,
  },
  bubbleOwn: {
    backgroundColor: colors.brandRed,
    borderBottomRightRadius: radius.sm,
  },
  bubbleOther: {
    backgroundColor: colors.bgMuted,
    borderBottomLeftRadius: radius.sm,
  },
  body: { fontSize: fontSize.base },
  bodyOwn: { color: colors.bg },
  bodyOther: { color: colors.text },
  metaRow: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: spacing[1], marginTop: spacing[1] },
  meta: { fontSize: fontSize.xs },
  metaOwn: { color: "rgba(255,255,255,0.85)" },
  metaOther: { color: colors.mutedText },
  metaError: { color: colors.danger },
  systemWrap: { paddingHorizontal: spacing[4], paddingVertical: spacing[2], alignItems: "center" },
  systemText: { fontSize: fontSize.xs, color: colors.mutedText, textAlign: "center" },
});
