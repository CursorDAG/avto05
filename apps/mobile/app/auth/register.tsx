import { RegisterRequest } from "@avto05/validators";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useRouter } from "expo-router";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { z } from "zod";

import { authApi } from "../../lib/api/auth";
import { t } from "../../lib/i18n";
import { useSession } from "../../lib/session";
import { colors, fontSize, radius, spacing } from "../../lib/theme";

const FormSchema = RegisterRequest.extend({
  confirmPassword: z.string().min(8).max(128),
}).refine((data) => data.password === data.confirmPassword, {
  path: ["confirmPassword"],
  message: t.auth.register.passwordsMismatch,
});

type FormValues = z.infer<typeof FormSchema>;

export default function RegisterScreen() {
  const router = useRouter();
  const { login } = useSession();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(FormSchema),
    defaultValues: {
      email: "",
      password: "",
      confirmPassword: "",
      name: "",
      captchaToken: "mobile-skip",
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      await authApi.register({
        email: values.email,
        password: values.password,
        name: values.name?.trim() ? values.name.trim() : undefined,
        captchaToken: values.captchaToken,
      });
      // После регистрации — пробуем сразу залогинить, чтобы попасть в /(tabs).
      // Backend может потребовать верификацию email — тогда login кинет 401/403,
      // в этом случае показываем ошибку и пользователь идёт по ссылке на login.
      await login({
        email: values.email,
        password: values.password,
        captchaToken: values.captchaToken,
        captchaValue: 0,
      });
      router.replace("/(tabs)");
    } catch (e) {
      const message = e instanceof Error ? e.message : t.auth.register.genericError;
      setSubmitError(message);
    }
  });

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{t.auth.register.title}</Text>
        <Text style={styles.muted}>{t.auth.register.subtitle}</Text>

        <View style={styles.field}>
          <Text style={styles.label}>{t.auth.register.nameLabel}</Text>
          <Controller
            control={control}
            name="name"
            render={({
              field: { onChange, onBlur, value },
            }: {
              field: { onChange: (v: string) => void; onBlur: () => void; value: string | undefined };
            }) => (
              <TextInput
                style={[styles.input, errors.name && styles.inputError]}
                autoCapitalize="words"
                placeholder={t.auth.register.namePlaceholder}
                placeholderTextColor={colors.mutedText}
                onBlur={onBlur}
                onChangeText={onChange}
                value={value ?? ""}
                accessibilityLabel={t.auth.register.nameLabel}
                testID="register-name"
              />
            )}
          />
          {errors.name ? <Text style={styles.errorText}>{errors.name.message}</Text> : null}
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{t.auth.register.emailLabel}</Text>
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
                placeholder={t.auth.register.emailPlaceholder}
                placeholderTextColor={colors.mutedText}
                onBlur={onBlur}
                onChangeText={onChange}
                value={value}
                accessibilityLabel={t.auth.register.emailLabel}
                testID="register-email"
              />
            )}
          />
          {errors.email ? <Text style={styles.errorText}>{errors.email.message}</Text> : null}
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{t.auth.register.passwordLabel}</Text>
          <Controller
            control={control}
            name="password"
            render={({
              field: { onChange, onBlur, value },
            }: {
              field: { onChange: (v: string) => void; onBlur: () => void; value: string };
            }) => (
              <TextInput
                style={[styles.input, errors.password && styles.inputError]}
                autoCapitalize="none"
                autoComplete="password-new"
                secureTextEntry
                placeholder={t.auth.register.passwordPlaceholder}
                placeholderTextColor={colors.mutedText}
                onBlur={onBlur}
                onChangeText={onChange}
                value={value}
                accessibilityLabel={t.auth.register.passwordLabel}
                testID="register-password"
              />
            )}
          />
          {errors.password ? (
            <Text style={styles.errorText}>{errors.password.message}</Text>
          ) : null}
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{t.auth.register.confirmPasswordLabel}</Text>
          <Controller
            control={control}
            name="confirmPassword"
            render={({
              field: { onChange, onBlur, value },
            }: {
              field: { onChange: (v: string) => void; onBlur: () => void; value: string };
            }) => (
              <TextInput
                style={[styles.input, errors.confirmPassword && styles.inputError]}
                autoCapitalize="none"
                autoComplete="password-new"
                secureTextEntry
                placeholder={t.auth.register.confirmPasswordPlaceholder}
                placeholderTextColor={colors.mutedText}
                onBlur={onBlur}
                onChangeText={onChange}
                value={value}
                accessibilityLabel={t.auth.register.confirmPasswordLabel}
                testID="register-password-confirm"
              />
            )}
          />
          {errors.confirmPassword ? (
            <Text style={styles.errorText}>{errors.confirmPassword.message}</Text>
          ) : null}
        </View>

        {submitError ? (
          <Text style={styles.submitError} testID="register-submit-error">
            {submitError}
          </Text>
        ) : null}

        <Pressable
          style={[styles.submitBtn, isSubmitting && styles.submitBtnDisabled]}
          onPress={onSubmit}
          disabled={isSubmitting}
          accessibilityRole="button"
          testID="register-submit"
        >
          {isSubmitting ? (
            <ActivityIndicator color={colors.bg} />
          ) : (
            <Text style={styles.submitBtnText}>{t.auth.register.submit}</Text>
          )}
        </Pressable>

        <View style={styles.linksRow}>
          <Text style={styles.muted}>{t.auth.register.haveAccount} </Text>
          <Link href="/auth/login" style={styles.link} testID="register-link-login">
            {t.auth.register.loginLink}
          </Link>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: spacing[6], gap: spacing[3] },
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
