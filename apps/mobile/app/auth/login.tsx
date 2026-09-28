import { LoginRequest } from "@avto05/validators";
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
import type { z } from "zod";

import { CaptchaSlider } from "../../components/CaptchaSlider";
import { t } from "../../lib/i18n";
import { useSession } from "../../lib/session";
import { colors, fontSize, radius, spacing } from "../../lib/theme";

type FormValues = z.infer<typeof LoginRequest>;

export default function LoginScreen() {
  const router = useRouter();
  const { login } = useSession();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [captchaResetKey, setCaptchaResetKey] = useState(0);

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(LoginRequest),
    defaultValues: { email: "", password: "", captchaToken: "" },
  });
  const canSubmit = !isSubmitting && watch("captchaToken") !== "";

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      await login(values);
      router.replace("/(tabs)");
    } catch (e) {
      const message = e instanceof Error ? e.message : t.auth.login.genericError;
      setSubmitError(message);
      // Пропуск капчи одноразовый: сервер уже погасил его, нужна новая проверка.
      setCaptchaResetKey((value) => value + 1);
    }
  });

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{t.auth.login.title}</Text>
        <Text style={styles.muted}>{t.auth.login.subtitle}</Text>

        <View style={styles.field}>
          <Text style={styles.label}>Email</Text>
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
                placeholder="you@example.com"
                placeholderTextColor={colors.mutedText}
                onBlur={onBlur}
                onChangeText={onChange}
                value={value}
                accessibilityLabel="Email"
                testID="login-email"
              />
            )}
          />
          {errors.email ? <Text style={styles.errorText}>{errors.email.message}</Text> : null}
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Пароль</Text>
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
                autoComplete="password"
                secureTextEntry
                placeholder="••••••••"
                placeholderTextColor={colors.mutedText}
                onBlur={onBlur}
                onChangeText={onChange}
                value={value}
                accessibilityLabel="Пароль"
                testID="login-password"
              />
            )}
          />
          {errors.password ? <Text style={styles.errorText}>{errors.password.message}</Text> : null}
        </View>

        <CaptchaSlider
          resetKey={captchaResetKey}
          onToken={(token) => setValue("captchaToken", token)}
        />

        {submitError ? (
          <Text style={styles.submitError} testID="login-submit-error">
            {submitError}
          </Text>
        ) : null}

        <Pressable
          style={[styles.submitBtn, !canSubmit && styles.submitBtnDisabled]}
          onPress={onSubmit}
          disabled={!canSubmit}
          accessibilityRole="button"
          testID="login-submit"
        >
          {isSubmitting ? (
            <ActivityIndicator color={colors.bg} />
          ) : (
            <Text style={styles.submitBtnText}>{t.auth.login.submit}</Text>
          )}
        </Pressable>

        <View style={styles.linksRow}>
          <Link href="/auth/forgot" style={styles.link} testID="login-link-forgot">
            {t.auth.login.forgotLink}
          </Link>
        </View>
        <View style={styles.linksRow}>
          <Text style={styles.muted}>{t.auth.login.noAccount} </Text>
          <Link href="/auth/register" style={styles.link} testID="login-link-register">
            {t.auth.login.registerLink}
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
    marginTop: spacing[2],
  },
  link: { color: colors.brandRed, fontSize: fontSize.sm, fontWeight: "600" },
});
