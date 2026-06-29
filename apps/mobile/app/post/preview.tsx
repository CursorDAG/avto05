import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";

import { t } from "../../lib/i18n";
import { postDraft, usePostDraft } from "../../lib/state/postDraft";
import { submitDraft, type SubmitProgress } from "../../lib/state/postSubmit";
import { colors, fontSize, radius, spacing } from "../../lib/theme";

import { PostStepLayout } from "./_layout-step";

const TOTAL_STEPS = 5;
const FALLBACK_CATEGORY_ID = "auto";

export default function PostPreviewScreen() {
  const router = useRouter();
  const draft = usePostDraft((s) => s);
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState<SubmitProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit() {
    setSubmitting(true);
    setError(null);
    setProgress({ uploaded: 0, total: draft.photos.length, failed: 0 });
    try {
      const result = await submitDraft(FALLBACK_CATEGORY_ID, {
        concurrency: 3,
        onProgress: (p) => setProgress(p),
      });
      postDraft.reset();
      router.replace(`/listing/${result.shortId}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : t.post.errors.generic;
      setError(message);
      Alert.alert(t.post.errors.submitFailed, message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PostStepLayout
      step={5}
      total={TOTAL_STEPS}
      title={t.post.preview.title}
      onBack={() => router.back()}
    >
      <View style={styles.summaryRow}>
        <Text style={styles.summaryLabel}>{t.post.basics.brandLabel}</Text>
        <Text style={styles.summaryValue}>{draft.brandName ?? "—"}</Text>
      </View>
      <View style={styles.summaryRow}>
        <Text style={styles.summaryLabel}>{t.post.basics.modelLabel}</Text>
        <Text style={styles.summaryValue}>{draft.modelName ?? "—"}</Text>
      </View>
      <View style={styles.summaryRow}>
        <Text style={styles.summaryLabel}>{t.post.basics.yearLabel}</Text>
        <Text style={styles.summaryValue}>{draft.year ?? "—"}</Text>
      </View>
      <View style={styles.summaryRow}>
        <Text style={styles.summaryLabel}>{t.post.description.priceLabel}</Text>
        <Text style={styles.summaryValue}>{draft.price ?? "—"}</Text>
      </View>
      <View style={styles.summaryRow}>
        <Text style={styles.summaryLabel}>{t.post.photos.title}</Text>
        <Text style={styles.summaryValue}>{draft.photos.length}</Text>
      </View>

      {progress && submitting ? (
        <View style={styles.progressBox} testID="post-submit-progress">
          <Text style={styles.progressText}>
            {t.post.preview.progress(progress.uploaded, progress.total)}
          </Text>
        </View>
      ) : null}

      {error ? (
        <Text style={styles.error} testID="post-submit-error">
          {error}
        </Text>
      ) : null}

      <Pressable
        onPress={submitting ? undefined : onSubmit}
        disabled={submitting}
        style={[styles.submit, submitting && styles.submitDisabled]}
        testID="post-submit"
      >
        <Text style={styles.submitText}>
          {submitting ? t.post.preview.submitting : t.post.preview.submit}
        </Text>
      </Pressable>
    </PostStepLayout>
  );
}

const styles = StyleSheet.create({
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: spacing[2],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  summaryLabel: {
    color: colors.mutedText,
    fontSize: fontSize.sm,
  },
  summaryValue: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "500",
  },
  progressBox: {
    backgroundColor: colors.bgMuted,
    padding: spacing[3],
    borderRadius: radius.md,
    marginTop: spacing[3],
  },
  progressText: {
    color: colors.text,
    fontSize: fontSize.sm,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
    marginTop: spacing[2],
  },
  submit: {
    backgroundColor: colors.brandRed,
    borderRadius: radius.md,
    paddingVertical: spacing[4],
    alignItems: "center",
    marginTop: spacing[4],
  },
  submitDisabled: {
    opacity: 0.5,
  },
  submitText: {
    color: colors.bg,
    fontSize: fontSize.base,
    fontWeight: "700",
  },
});
