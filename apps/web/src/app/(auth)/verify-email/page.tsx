import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@avto05/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { publicEnv } from '@/lib/env';

export const metadata: Metadata = {
  title: 'Подтверждение email',
  alternates: { canonical: '/verify-email' },
  robots: { index: false, follow: false },
};

interface Props {
  searchParams: Promise<{ token?: string }>;
}

export default async function VerifyEmailPage({ searchParams }: Props) {
  const t = await getTranslations('auth.verifyEmail');
  const { token } = await searchParams;

  if (!token) {
    return (
      <Card className="shadow-md">
        <CardHeader>
          <CardTitle>{t('errorTitle')}</CardTitle>
          <CardDescription>{t('missingToken')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/" className="text-brand-red-500 hover:underline">
            {t('toHome')}
          </Link>
        </CardContent>
      </Card>
    );
  }

  let ok = false;
  try {
    const apiBase = (process.env.SERVER_API_URL ?? publicEnv.NEXT_PUBLIC_API_URL).replace(/\/$/, '');
    const res = await fetch(`${apiBase}/auth/email/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
      cache: 'no-store',
    });
    ok = res.ok;
  } catch {
    ok = false;
  }

  return (
    <Card className="shadow-md">
      <CardHeader>
        <CardTitle>{ok ? t('successTitle') : t('errorTitle')}</CardTitle>
        <CardDescription>{ok ? t('successBody') : t('errorBody')}</CardDescription>
      </CardHeader>
      <CardContent>
        <Link
          href={ok ? '/login' : '/'}
          className="text-brand-red-500 hover:underline"
        >
          {ok ? t('toLogin') : t('toHome')}
        </Link>
      </CardContent>
    </Card>
  );
}
