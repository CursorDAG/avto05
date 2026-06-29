import { PasswordForgotRequest } from "@avto05/validators";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useRouter } from "expo-router";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { z } from "zod";

import { authApi } from "../../lib/api/auth";
import { t } from "../../lib/i18n";
import { colors, fontSize, radius, spacing } from "../../lib/theme";

type FormValues = z.infer<typeof PasswordForgotRequest>;

export default function ForgotScreen() {
  const router = useRouter();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(PasswordForgotRequest),
    defaultValues: { email: "", captchaToken: "mobile-skip" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      await authApi.forgotPassword(values);
      setSentTo(values.email);
    } catch (e) {
      const message = e instanceof Error ? e.message : t.auth.forgot.genericError;
      setSubmitError(message);
    }
  });

  if (sentTo) {
    return (
      <View style={styles.container} testID="forgot-success">
        <Text style={styles.title}>{t.auth.forgot.successTitle}</Text>
        <Text style={styles.muted}>{t.auth.forgot.successText(sentTo)}</Text>
        <Pressable
          style={styles.submitBtn}
          onPress={() => router.replace("/auth/login")}
          accessibilityRole="button"
          testID="forgot-back-to-login"
        >
          <Text style={styles.submitBtnText}>{t.auth.forgot.backToLogin}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Text style={styles.title}>{t.auth.forgot.title}</Text>
      <Text style={styles.muted}>{t.auth.forgot.subtitle}</Text>

      <View style={styles.field}>
        <Text style={styles.label}>{t.auth.forgot.emailLabel}</Text>
        <Controller
          control={control}
          name="email"
          render={({
            field: { onChange, onBlur, value },
          }: {
            field: { onChange: (v: string) => void; onBlur: () => void; value: string };
          }) => (
            <TextInput
              style={[styles.input, errors.email && styles.inputError]}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              placeholder={t.auth.forgot.emailPlaceholder}
              placeholderTextColor={colors.mutedText}
              onBlur={onBlur}
              onChangeText={onChange}
              value={value}
              accessibilityLabel={t.auth.forgot.emailLabel}
              testID="forgot-email"
            />
          )}
        />
        {errors.email ? <Text style={styles.errorText}>{errors.email.message}</Text> : null}
      </View>

      {submitError ? (
        <Text style={styles.submitError} testID="forgot-submit-error">
          {submitError}
        </Text>
      ) : null}

      <Pressable
        style={[styles.submitBtn, isSubmitting && styles.submitBtnDisabled]}
        onPress={onSubmit}
        disabled={isSubmitting}
        accessibilityRole="button"
        testID="forgot-submit"
      >
        {isSubmitting ? (
          <ActivityIndicator color={colors.bg} />
        ) : (
          <Text style={styles.submitBtnText}>{t.auth.forgot.submit}</Text>
        )}
      </Pressable>

      <View style={styles.linksRow}>
        <Link href="/auth/login" style={styles.link} testID="forgot-link-login">
          {t.auth.forgot.backToLogin}
        </Link>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: spacing[6], gap: spacing[3] },
  title: { fontSize: fontSize["2xl"], fontWeight: "700", color: colors.text },
  muted: { fontSize: fontSize.sm, color: colors.mutedText, marginBottom: spacing[2] },
  field: { gap: spacing[1] },
  label: { fontSize: fontSize.sm, color: colors.text, fontWeight: "500" },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing[3],
    fontSize: fontSize.base,
    color: colors.text,
    backgroundColor: colors.bg,
  },
  inputError: { borderColor: colors.danger },
  errorText: { color: colors.danger, fontSize: fontSize.xs },
  submitError: { color: colors.danger, fontSize: fontSize.sm, textAlign: "center" },
  submitBtn: {
    backgroundColor: colors.brandRed,
    paddingVertical: spacing[3],
    borderRadius: radius.md,
    alignItems: "center",
    marginTop: spacing[2],
  },
  submitBtnDisabled: { opacity: 0.6 },
  submitBtnText: { color: colors.bg, fontSize: fontSize.base, fontWeight: "600" },
  linksRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: spacing[4],
  },
  link: { color: colors.brandRed, fontSize: fontSize.sm, fontWeight: "600" },
});
