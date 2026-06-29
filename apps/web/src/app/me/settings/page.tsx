import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { SettingsSections } from '@/components/me/SettingsSections';

export const metadata: Metadata = {
  title: 'Настройки',
  alternates: { canonical: '/me/settings' },
  robots: { index: false, follow: false },
};

export default async function SettingsPage() {
  const t = await getTranslations('settings');
  return (
    <>
      <header className="container-content pt-10">
        <h1 className="text-3xl font-bold text-neutral-900">{t('title')}</h1>
        <p className="mt-2 text-neutral-600">{t('subtitle')}</p>
      </header>
      <SettingsSections />
    </>
  );
}
