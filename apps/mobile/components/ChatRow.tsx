import { Image, Pressable, StyleSheet, Text, View } from "react-native";

import type { ConversationListItem } from "../lib/api/chat";
import { t } from "../lib/i18n";
import { colors, fontSize, radius, spacing } from "../lib/theme";

export interface ChatRowProps {
  item: ConversationListItem;
  onPress: (id: string) => void;
}

export function ChatRow({ item, onPress }: ChatRowProps) {
  const avatar = item.counterpartAvatarUrl;
  const name = item.counterpartName || t.chat.anonymous;
  const preview = item.lastMessagePreview ?? "";
  const timestamp = t.chat.relative(item.lastMessageAt);
  const unread = item.unreadCount > 0;

  return (
    <Pressable
      onPress={() => onPress(item.id)}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      accessibilityRole="button"
      testID={`chat-row-${item.id}`}
    >
      <View style={styles.avatar} accessibilityElementsHidden>
        {avatar ? (
          <Image source={{ uri: avatar }} style={styles.avatarImg} />
        ) : (
          <Text style={styles.avatarPlaceholder}>{name.slice(0, 1).toUpperCase()}</Text>
        )}
      </View>
      <View style={styles.body}>
        <View style={styles.topRow}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          {timestamp ? <Text style={styles.time}>{timestamp}</Text> : null}
        </View>
        <View style={styles.bottomRow}>
          <Text
            style={[styles.preview, unread && styles.previewUnread]}
            numberOfLines={1}
          >
            {preview || item.listingTitle}
          </Text>
          {unread ? (
            <View style={styles.badge} testID={`chat-row-${item.id}-badge`}>
              <Text style={styles.badgeText}>{t.chat.unread(item.unreadCount)}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    gap: spacing[3],
    backgroundColor: colors.bg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowPressed: { backgroundColor: colors.bgMuted },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.bgMuted,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  avatarImg: { width: 48, height: 48 },
  avatarPlaceholder: { fontSize: fontSize.lg, color: colors.mutedText, fontWeight: "600" },
  body: { flex: 1, gap: spacing[1] },
  topRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing[2] },
  bottomRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing[2] },
  name: { fontSize: fontSize.base, color: colors.text, fontWeight: "600", flexShrink: 1 },
  time: { fontSize: fontSize.xs, color: colors.mutedText },
  preview: { fontSize: fontSize.sm, color: colors.mutedText, flex: 1 },
  previewUnread: { color: colors.text, fontWeight: "500" },
  badge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: spacing[2],
    borderRadius: radius.full,
    backgroundColor: colors.brandRed,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: colors.bg, fontSize: fontSize.xs, fontWeight: "700" },
});
