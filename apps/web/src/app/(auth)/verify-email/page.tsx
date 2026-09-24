import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@avto05/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { VerifyEmailForm } from '@/components/auth/VerifyEmailForm';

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

  return <VerifyEmailForm token={token} />;
}
