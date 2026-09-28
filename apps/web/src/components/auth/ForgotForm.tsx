'use client';

import {
  Button,
  CaptchaWidget,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
} from '@avto05/ui';
import { PasswordForgotRequest } from '@avto05/validators';
import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';

import { authApi } from '@/lib/api/auth';
import { publicEnv } from '@/lib/env';
import { mapApiErrorToI18n } from '@/lib/error-i18n';

type FormValues = z.infer<typeof PasswordForgotRequest>;

export function ForgotForm() {
  const t = useTranslations('auth.forgot');
  const tc = useTranslations('auth.common');
  const [serverError, setServerError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [captchaResetKey, setCaptchaResetKey] = useState(0);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(PasswordForgotRequest),
    defaultValues: { email: '', captchaToken: '', captchaValue: 0 },
  });

  const captchaToken = watch('captchaToken');

  async function onSubmit(values: FormValues): Promise<void> {
    setServerError(null);
    try {
      await authApi.forgotPassword(values);
      setSent(true);
    } catch (err) {
      setServerError(tc(mapApiErrorToI18n(err)));
      // API гасит токен капчи на любой проверке — для повтора нужен новый челлендж.
      setCaptchaResetKey((key) => key + 1);
    }
  }

  if (sent) {
    return (
      <Card className="shadow-md">
        <CardHeader>
          <CardTitle>{t('sentTitle')}</CardTitle>
          <CardDescription>{t('sentBody')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/login" className="text-brand-red-500 hover:underline">
            {t('backToLogin')}
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="shadow-md">
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription>{t('subtitle')}</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-neutral-700">{t('email')}</span>
            <Input type="email" autoComplete="email" invalid={!!errors.email} {...register('email')} />
          </label>
          <CaptchaWidget
            apiUrl={publicEnv.NEXT_PUBLIC_API_URL}
            resetKey={captchaResetKey}
            onToken={(token) => setValue('captchaToken', token, { shouldValidate: true })}
            onValue={(value) => setValue('captchaValue', value, { shouldValidate: true })}
          />
          {serverError ? (
            <p role="alert" className="rounded-sm bg-danger/10 p-2 text-sm text-danger">
              {serverError}
            </p>
          ) : null}
          <Button type="submit" disabled={isSubmitting || !captchaToken} fullWidth>
            {isSubmitting ? tc('submitting') : t('submit')}
          </Button>
          <p className="text-center text-sm text-neutral-600">
            <Link href="/login" className="text-brand-red-500 hover:underline">
              {t('backToLogin')}
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
