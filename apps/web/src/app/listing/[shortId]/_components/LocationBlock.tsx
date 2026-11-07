import { MapPin } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { ListingMap } from '@/components/listing/ListingMap';

interface LocationBlockProps {
  cityName: string;
  regionName: string;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
}

export function LocationBlock({ cityName, regionName, address, lat, lng }: LocationBlockProps) {
  const t = useTranslations('listing.detail.location');
  const streetAddress = address?.trim() || null;

  return (
    <section
      aria-labelledby="location-title"
      className="rounded-xl border border-neutral-200 bg-white p-5"
    >
      <h2 id="location-title" className="mb-3 text-lg font-semibold text-neutral-900">
        {t('title')}
      </h2>
      <div className="flex items-center gap-2 text-base text-neutral-800">
        <MapPin className="h-5 w-5 shrink-0 text-neutral-500" aria-hidden />
        <span>
          {cityName}
          <span className="text-neutral-400">, </span>
          <span className="text-neutral-600">{regionName}</span>
        </span>
      </div>
      {streetAddress ? (
        <p className="mt-1.5 flex items-start gap-2 text-sm text-neutral-600">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" aria-hidden />
          <span>
            <span className="text-neutral-400">{t('address')}: </span>
            {streetAddress}
          </span>
        </p>
      ) : null}
      <ListingMap
        className="mt-3"
        location={{ lat, lng, address: streetAddress, cityName, regionName }}
        title={t('mapTitle', { city: cityName })}
        openLabel={t('openInMap')}
      />
    </section>
  );
}
