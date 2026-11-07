'use client';

import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  PasswordInput,
} from '@avto05/ui';
import { PasswordResetRequest } from '@avto05/validators';
import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { authApi } from '@/lib/api/auth';
import { mapApiErrorToI18n } from '@/lib/error-i18n';

const FormSchema = PasswordResetRequest.extend({
  confirmPassword: z.string().min(8),
}).refine((d) => d.newPassword === d.confirmPassword, {
  path: ['confirmPassword'],
  message: 'mismatch',
});
type FormValues = z.infer<typeof FormSchema>;

export function ResetForm({ token }: { token: string | null }) {
  const t = useTranslations('auth.reset');
  const tc = useTranslations('auth.common');
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(FormSchema),
    defaultValues: { token: token ?? '', newPassword: '', confirmPassword: '' },
  });

  if (!token) {
    return (
      <Card className="shadow-md">
        <CardHeader>
          <CardTitle>{t('title')}</CardTitle>
          <CardDescription>{t('missingToken')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/forgot" className="text-brand-red-500 hover:underline">
            {tc('back')}
          </Link>
        </CardContent>
      </Card>
    );
  }

  async function onSubmit(values: FormValues): Promise<void> {
    setServerError(null);
    try {
      await authApi.resetPassword({ token: values.token, newPassword: values.newPassword });
      setDone(true);
    } catch (err) {
      setServerError(tc(mapApiErrorToI18n(err)));
    }
  }

  if (done) {
    return (
      <Card className="shadow-md">
        <CardHeader>
          <CardTitle>{t('successTitle')}</CardTitle>
          <CardDescription>{t('successBody')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/login" className="text-brand-red-500 hover:underline">
            {t('toLogin')}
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
          <input type="hidden" {...register('token')} />
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor="reset-password" className="text-neutral-700">
              {t('newPassword')}
            </label>
            <PasswordInput
              id="reset-password"
              autoComplete="new-password"
              invalid={!!errors.newPassword}
              {...register('newPassword')}
            />
          </div>
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor="reset-password-confirm" className="text-neutral-700">
              {t('confirmPassword')}
            </label>
            <PasswordInput
              id="reset-password-confirm"
              autoComplete="new-password"
              invalid={!!errors.confirmPassword}
              {...register('confirmPassword')}
            />
            {errors.confirmPassword?.message === 'mismatch' ? (
              <span className="text-xs text-danger">{t('passwordsMismatch')}</span>
            ) : null}
          </div>
          {serverError ? (
            <p role="alert" className="rounded-sm bg-danger/10 p-2 text-sm text-danger">
              {serverError}
            </p>
          ) : null}
          <Button type="submit" disabled={isSubmitting} fullWidth>
            {isSubmitting ? tc('submitting') : t('submit')}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
