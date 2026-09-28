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
  PasswordInput,
} from '@avto05/ui';
import { RegisterRequest } from '@avto05/validators';
import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';

import { track } from '@/lib/analytics/posthog';
import { authApi } from '@/lib/api/auth';
import { publicEnv } from '@/lib/env';
import { mapApiErrorToI18n } from '@/lib/error-i18n';
import { syncLocalRecentlyViewedToServer } from '@/lib/recently-viewed/useRecentlyViewed';

type FormValues = z.infer<typeof RegisterRequest>;

export function RegisterForm() {
  const t = useTranslations('auth.register');
  const tc = useTranslations('auth.common');
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [captchaResetKey, setCaptchaResetKey] = useState(0);

  useEffect(() => {
    track('signup_started', { source: 'register_page' });
  }, []);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(RegisterRequest),
    defaultValues: { email: '', password: '', name: '', captchaToken: '', captchaValue: 0 },
  });

  const captchaToken = watch('captchaToken');

  async function onSubmit(values: FormValues): Promise<void> {
    setServerError(null);
    try {
      await authApi.register(values);
      track('signup_completed', { method: 'email' });
      await syncLocalRecentlyViewedToServer().catch(() => undefined);
      setDone(true);
    } catch (err) {
      setServerError(tc(mapApiErrorToI18n(err)));
      // API гасит токен капчи на любой проверке — для повтора нужен новый челлендж.
      setCaptchaResetKey((key) => key + 1);
    }
  }

  if (done) {
    return (
      <Card className="shadow-md">
        <CardHeader>
          <CardTitle>{t('checkInboxTitle')}</CardTitle>
          <CardDescription>{t('checkInbox')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/login" className="text-brand-red-500 hover:underline">
            {t('login')}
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
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-neutral-700">{t('name')}</span>
            <Input autoComplete="name" invalid={!!errors.name} {...register('name')} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-neutral-700">{t('password')}</span>
            <PasswordInput
              autoComplete="new-password"
              invalid={!!errors.password}
              {...register('password')}
            />
            <span className="text-xs text-neutral-500">{t('passwordHint')}</span>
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
            {t('haveAccount')}{' '}
            <Link href="/login" className="text-brand-red-500 hover:underline">
              {t('login')}
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
