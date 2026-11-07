import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { NewListingClient } from './_NewListingClient';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('listing.create');
  return {
    title: t('title'),
    robots: { index: false, follow: false },
  };
}

interface Props {
  searchParams: Promise<{ kind?: string }>;
}

export default async function NewListingPage({ searchParams }: Props) {
  const { kind } = await searchParams;
  const initialKind = kind === 'part' ? 'PART' : kind === 'wheel' ? 'WHEEL' : 'VEHICLE';
  // Ключ читается из runtime-env сервера (не вшивается в бандл при сборке):
  // пустое значение просто скрывает выбор точки на карте.
  const mapsKey = process.env.YANDEX_MAPS_API_KEY?.trim() ?? '';
  return (
    <div className="container-content py-12">
      <div className="mx-auto w-full max-w-2xl">
        <NewListingClient initialKind={initialKind} mapsKey={mapsKey} />
      </div>
    </div>
  );
}
