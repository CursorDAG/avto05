import type { ListingListItem } from "@avto05/types";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";

import { colors, fontSize, radius, spacing } from "../lib/theme";

export type ListingCardProps = {
  item: ListingListItem;
  onPress?: () => void;
  variant?: "full" | "compact";
  testID?: string;
};

export function formatPrice(price: string, currency: string): string {
  const value = Number(price);
  if (!Number.isFinite(value)) return `${price} ${currency}`;
  try {
    return new Intl.NumberFormat("ru-RU", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${price} ${currency}`;
  }
}

export function ListingCard({ item, onPress, variant = "full", testID }: ListingCardProps) {
  const photo = item.cover?.thumbUrl ?? item.cover?.url ?? null;
  const compact = variant === "compact";

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={compact ? styles.cardCompact : styles.card}
      testID={testID}
    >
      {photo ? (
        <Image
          source={{ uri: photo }}
          style={compact ? styles.coverCompact : styles.cover}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View
          style={[
            compact ? styles.coverCompact : styles.cover,
            styles.coverPlaceholder,
          ]}
        >
          <Text style={styles.coverPlaceholderText}>Нет фото</Text>
        </View>
      )}
      <View style={compact ? styles.bodyCompact : styles.body}>
        <Text style={styles.title} numberOfLines={2}>
          {item.title}
        </Text>
        <Text style={styles.price}>{formatPrice(item.price, item.currency)}</Text>
        <Text style={styles.meta} numberOfLines={1}>
          {item.year} · {item.mileage.toLocaleString("ru-RU")} км
        </Text>
        <Text style={styles.muted} numberOfLines={1}>
          {item.cityName}, {item.regionName}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.bg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    marginBottom: spacing[3],
  },
  cardCompact: {
    backgroundColor: colors.bg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    width: 220,
    marginRight: spacing[3],
  },
  cover: { width: "100%", height: 200, backgroundColor: colors.bgMuted },
  coverCompact: { width: "100%", height: 130, backgroundColor: colors.bgMuted },
  coverPlaceholder: { alignItems: "center", justifyContent: "center" },
  coverPlaceholderText: { color: colors.mutedText, fontSize: fontSize.sm },
  body: { padding: spacing[3], gap: spacing[1] },
  bodyCompact: { padding: spacing[2], gap: spacing[1] },
  title: { fontSize: fontSize.base, fontWeight: "600", color: colors.text },
  price: { fontSize: fontSize.lg, fontWeight: "700", color: colors.brandRed },
  meta: { fontSize: fontSize.sm, color: colors.text },
  muted: { fontSize: fontSize.sm, color: colors.mutedText },
});
