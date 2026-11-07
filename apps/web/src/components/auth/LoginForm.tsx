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
import { LoginRequest } from '@avto05/validators';
import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';

import { track } from '@/lib/analytics/posthog';
import { authApi } from '@/lib/api/auth';
import { publicEnv } from '@/lib/env';
import { mapApiErrorToI18n } from '@/lib/error-i18n';
import { syncLocalRecentlyViewedToServer } from '@/lib/recently-viewed/useRecentlyViewed';

type FormValues = z.infer<typeof LoginRequest>;

export function LoginForm() {
  const t = useTranslations('auth.login');
  const tc = useTranslations('auth.common');
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [captchaResetKey, setCaptchaResetKey] = useState(0);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(LoginRequest),
    defaultValues: { email: '', password: '', captchaToken: '' },
  });

  const captchaToken = watch('captchaToken');

  async function onSubmit(values: FormValues): Promise<void> {
    setServerError(null);
    try {
      await authApi.login(values);
      track('login_completed', { method: 'email' });
      await syncLocalRecentlyViewedToServer().catch(() => undefined);
      router.push('/me');
      router.refresh();
    } catch (err) {
      setServerError(tc(mapApiErrorToI18n(err)));
      // API гасит токен капчи на любой проверке — для повтора нужен новый челлендж.
      setCaptchaResetKey((key) => key + 1);
    }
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
            <Input
              type="email"
              autoComplete="email"
              invalid={!!errors.email}
              {...register('email')}
            />
          </label>
          <div className="flex flex-col gap-1 text-sm">
            {/* htmlFor вместо обёртки: кнопка «Показать пароль» внутри <label>
                попадала в accessible name поля («Пароль Показать пароль»). */}
            <label htmlFor="login-password" className="text-neutral-700">
              {t('password')}
            </label>
            <PasswordInput
              id="login-password"
              autoComplete="current-password"
              invalid={!!errors.password}
              {...register('password')}
            />
          </div>
          <input type="hidden" {...register('captchaToken')} />
          <CaptchaWidget
            apiUrl={publicEnv.NEXT_PUBLIC_API_URL}
            resetKey={captchaResetKey}
            onToken={(token) => setValue('captchaToken', token, { shouldValidate: true })}
          />
          {serverError ? (
            <p role="alert" className="rounded-sm bg-danger/10 p-2 text-sm text-danger">
              {serverError}
            </p>
          ) : null}
          <Button type="submit" disabled={isSubmitting || !captchaToken} fullWidth>
            {isSubmitting ? tc('submitting') : t('submit')}
          </Button>
          <div className="flex justify-between text-sm text-neutral-600">
            <Link href="/forgot" className="text-brand-red-500 hover:underline">
              {t('forgot')}
            </Link>
            <span>
              {t('noAccount')}{' '}
              <Link href="/register" className="text-brand-red-500 hover:underline">
                {t('register')}
              </Link>
            </span>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
