'use client';

import type { UserDto } from '@avto05/types';
import { Button, Card, CardContent, CardHeader, CardTitle } from '@avto05/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { authApi, meApi } from '@/lib/api/auth';
import { ApiError } from '@/lib/api/client';

export function MeView() {
  const t = useTranslations('me');
  const router = useRouter();
  const [user, setUser] = useState<UserDto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    meApi
      .get()
      .then((u) => {
        if (!cancelled) setUser(u);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace('/login');
          return;
        }
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function handleLogout(): Promise<void> {
    try {
      await authApi.logout();
    } catch {
      /* ignore */
    }
    router.replace('/login');
    router.refresh();
  }

  if (loading) {
    return <div className="container-content py-12 text-neutral-500">…</div>;
  }
  if (!user) return null;

  return (
    <div className="container-content py-12">
      <h1 className="text-3xl font-bold text-neutral-900">{t('title')}</h1>
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>{user.name}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm text-neutral-700">
          <div>
            <span className="text-neutral-500">{t('stats.email')}:</span> {user.email}{' '}
            <span className={user.emailVerifiedAt ? 'text-success' : 'text-danger'}>
              ({user.emailVerifiedAt ? t('stats.emailVerified') : t('stats.emailUnverified')})
            </span>
          </div>
          <div>
            {t('stats.memberSince', { date: new Date(user.createdAt).toLocaleDateString('ru-RU') })}
          </div>
          {user.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.avatarUrl} alt="" className="mt-2 h-16 w-16 rounded-full object-cover" />
          ) : null}
        </CardContent>
      </Card>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button asChild variant="ghost">
          <Link href="/me/settings">{t('settingsLink')}</Link>
        </Button>
        <Button asChild variant="ghost">
          <Link href="/me/orders">{t('ordersLink')}</Link>
        </Button>
        <Button asChild variant="ghost">
          <Link href="/me/notification-preferences">{t('notificationsLink')}</Link>
        </Button>
        <Button asChild variant="ghost">
          <Link href="/messages">{t('messagesLink')}</Link>
        </Button>
        <Button asChild variant="ghost">
          <Link href="/verify-phone">{t('verifyPhoneLink')}</Link>
        </Button>
        <Button variant="ghost" onClick={handleLogout}>
          {t('logout')}
        </Button>
      </div>
      <p className="mt-8 rounded-md bg-neutral-100 px-4 py-3 text-sm text-neutral-600">
        {t('upcoming')}{' '}
        <Link href="/listing/new" className="font-medium text-brand-red-600 underline-offset-2 hover:underline">
          {t('upcomingCta')}
        </Link>
        .
      </p>
    </div>
  );
}
