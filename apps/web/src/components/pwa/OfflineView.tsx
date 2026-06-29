'use client';

import { Button, Logo } from '@avto05/ui';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

const OFFLINE_LINKS = [
  { href: '/', key: 'home' as const },
  { href: '/listings', key: 'catalog' as const },
  { href: '/me', key: 'me' as const },
  { href: '/me/notifications', key: 'notifications' as const },
];

export function OfflineView() {
  const t = useTranslations('pwa.offline');

  function retry(): void {
    if (typeof window !== 'undefined') window.location.reload();
  }

  return (
    <div className="container-content flex min-h-[70dvh] flex-col items-center justify-center gap-6 py-16 text-center">
      <Logo variant="mark" className="h-16 w-16" />
      <div className="space-y-2">
        <h1 className="text-3xl font-bold text-neutral-900">{t('title')}</h1>
        <p className="max-w-md text-neutral-600">{t('subtitle')}</p>
      </div>
      <Button variant="primary" onClick={retry}>
        {t('retry')}
      </Button>
      <nav aria-label={t('nav.title')} className="w-full max-w-sm">
        <h2 className="mb-3 text-sm font-medium text-neutral-500">{t('nav.title')}</h2>
        <ul className="grid grid-cols-2 gap-2">
          {OFFLINE_LINKS.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="block rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm font-medium text-neutral-800 hover:border-brand-red-500 hover:text-brand-red-600"
              >
                {t(`nav.${item.key}`)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
