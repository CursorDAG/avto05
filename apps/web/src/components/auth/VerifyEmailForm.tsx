'use client';

import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@avto05/ui';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { authApi } from '@/lib/api/auth';
import { mapApiErrorToI18n } from '@/lib/error-i18n';

export function VerifyEmailForm({ token }: { token: string }) {
  const t = useTranslations('auth.verifyEmail');
  const tc = useTranslations('auth.common');
  const [state, setState] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);

  async function verify(): Promise<void> {
    setState('submitting');
    setError(null);
    try {
      await authApi.emailVerify({ token });
      setState('success');
    } catch (err) {
      setError(tc(mapApiErrorToI18n(err)));
      setState('error');
    }
  }

  if (state === 'success') {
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
        <CardDescription>{t('confirmBody')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {error ? (
          <p role="alert" className="rounded-sm bg-danger/10 p-2 text-sm text-danger">
            {error}
          </p>
        ) : null}
        <Button type="button" onClick={verify} disabled={state === 'submitting'} fullWidth>
          {state === 'submitting' ? tc('submitting') : t('confirm')}
        </Button>
        <Link href="/" className="text-center text-sm text-brand-red-500 hover:underline">
          {t('toHome')}
        </Link>
      </CardContent>
    </Card>
  );
}
