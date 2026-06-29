import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from "react-native";

import type { DraftPhoto } from "../lib/state/postDraft";
import { colors, fontSize, radius, spacing } from "../lib/theme";

export type PhotoTileProps = {
  photo: DraftPhoto;
  index: number;
  isMain: boolean;
  mainBadgeLabel: string;
  retryLabel: string;
  onRemove: (localId: string) => void;
  onRetry?: (localId: string) => void;
};

export function PhotoTile({
  photo,
  index,
  isMain,
  mainBadgeLabel,
  retryLabel,
  onRemove,
  onRetry,
}: PhotoTileProps) {
  return (
    <View style={styles.tile} testID={`post-photo-${index}`}>
      <Image source={{ uri: photo.uri }} style={styles.image} />
      {photo.status === "uploading" ? (
        <View style={styles.overlay}>
          <ActivityIndicator color={colors.bg} />
        </View>
      ) : null}
      {photo.status === "done" ? (
        <View style={[styles.badge, styles.badgeOk]}>
          <Text style={styles.badgeText}>✓</Text>
        </View>
      ) : null}
      {photo.status === "failed" && onRetry ? (
        <Pressable
          onPress={() => onRetry(photo.localId)}
          style={styles.retry}
          testID={`post-photo-retry-${index}`}
        >
          <Text style={styles.retryText}>{retryLabel}</Text>
        </Pressable>
      ) : null}
      {isMain ? (
        <View style={styles.mainBadge} testID={`post-photo-main-${index}`}>
          <Text style={styles.mainBadgeText}>{mainBadgeLabel}</Text>
        </View>
      ) : null}
      <Pressable
        onPress={() => onRemove(photo.localId)}
        onLongPress={() => onRemove(photo.localId)}
        style={styles.remove}
        testID={`post-photo-remove-${index}`}
      >
        <Text style={styles.removeText}>×</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    aspectRatio: 1,
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: colors.bgMuted,
    position: "relative",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.4)",
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: spacing[1],
    left: spacing[1],
    backgroundColor: colors.success,
    paddingHorizontal: spacing[2],
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  badgeOk: {},
  badgeText: {
    color: colors.bg,
    fontSize: fontSize.xs,
    fontWeight: "600",
  },
  retry: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.danger,
    paddingVertical: spacing[1],
    alignItems: "center",
  },
  retryText: {
    color: colors.bg,
    fontSize: fontSize.xs,
    fontWeight: "600",
  },
  mainBadge: {
    position: "absolute",
    bottom: spacing[1],
    left: spacing[1],
    backgroundColor: colors.brandRed,
    paddingHorizontal: spacing[2],
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  mainBadgeText: {
    color: colors.bg,
    fontSize: fontSize.xs,
    fontWeight: "600",
  },
  remove: {
    position: "absolute",
    top: spacing[1],
    right: spacing[1],
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center",
    justifyContent: "center",
  },
  removeText: {
    color: colors.bg,
    fontSize: fontSize.base,
    lineHeight: fontSize.base + 2,
  },
});
