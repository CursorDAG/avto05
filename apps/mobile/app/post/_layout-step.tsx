import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { t } from "../../lib/i18n";
import { colors, fontSize, radius, spacing } from "../../lib/theme";

export type PostStepProps = {
  step: number;
  total: number;
  title: string;
  children: ReactNode;
  nextLabel?: string;
  nextDisabled?: boolean;
  onNext?: () => void;
  onBack?: () => void;
  nextTestID?: string;
};

export function PostStepLayout({
  step,
  total,
  title,
  children,
  nextLabel,
  nextDisabled,
  onNext,
  onBack,
  nextTestID,
}: PostStepProps) {
  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.step}>{t.post.stepLabel(step, total)}</Text>
        <Text style={styles.title}>{title}</Text>
        <View style={styles.body}>{children}</View>
      </ScrollView>
      <View style={styles.footer}>
        {onBack ? (
          <Pressable onPress={onBack} style={[styles.btn, styles.secondaryBtn]} testID="post-back">
            <Text style={styles.secondaryBtnText}>{t.post.back}</Text>
          </Pressable>
        ) : (
          <View style={styles.btnPlaceholder} />
        )}
        {onNext ? (
          <Pressable
            onPress={nextDisabled ? undefined : onNext}
            style={[styles.btn, styles.primaryBtn, nextDisabled && styles.disabledBtn]}
            testID={nextTestID ?? "post-next"}
            disabled={nextDisabled}
          >
            <Text style={styles.primaryBtnText}>{nextLabel ?? t.post.next}</Text>
          </Pressable>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: spacing[4],
    paddingBottom: spacing[6],
  },
  step: {
    color: colors.mutedText,
    fontSize: fontSize.sm,
  },
  title: {
    color: colors.text,
    fontSize: fontSize["2xl"],
    fontWeight: "700",
    marginTop: spacing[1],
    marginBottom: spacing[4],
  },
  body: {
    gap: spacing[3],
  },
  footer: {
    flexDirection: "row",
    gap: spacing[2],
    padding: spacing[4],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.bg,
  },
  btn: {
    flex: 1,
    paddingVertical: spacing[3],
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  btnPlaceholder: {
    flex: 1,
  },
  primaryBtn: {
    backgroundColor: colors.brandRed,
  },
  primaryBtnText: {
    color: colors.bg,
    fontSize: fontSize.base,
    fontWeight: "600",
  },
  secondaryBtn: {
    backgroundColor: colors.bgMuted,
  },
  secondaryBtnText: {
    color: colors.text,
    fontSize: fontSize.base,
    fontWeight: "500",
  },
  disabledBtn: {
    opacity: 0.5,
  },
});

export const formStyles = StyleSheet.create({
  fieldLabel: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "500",
    marginBottom: spacing[1],
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[3],
    fontSize: fontSize.base,
    color: colors.text,
    backgroundColor: colors.bg,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.xs,
    marginTop: spacing[1],
  },
  helper: {
    color: colors.mutedText,
    fontSize: fontSize.xs,
    marginTop: spacing[1],
  },
});
