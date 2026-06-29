import { MapPin, Navigation } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface LocationBlockProps {
  cityName: string;
  regionName: string;
  lat?: number | null;
  lng?: number | null;
}

export function LocationBlock({ cityName, regionName, lat, lng }: LocationBlockProps) {
  const t = useTranslations('listing.detail.location');
  const hasCoords = typeof lat === 'number' && typeof lng === 'number';
  const coords = hasCoords ? `${lat},${lng}` : '42.985,47.505';
  const zoom = hasCoords ? 13 : 10;
  const center = hasCoords ? `${lat},${lng}` : '42.985,47.505';

  return (
    <section aria-labelledby="location-title" className="rounded-lg border border-neutral-200 bg-white p-5">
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
      <div className="mt-3 overflow-hidden rounded-md border border-neutral-100 shadow-sm">
        <iframe
          title={t('mapTitle', { city: cityName })}
          width="100%"
          height="250"
          frameBorder="0"
          scrolling="no"
          marginHeight={0}
          marginWidth={0}
          src={`https://www.openstreetmap.org/export/embed.html?bbox=${parseFloat(center.split(',')[1]) - 0.05}%2C${parseFloat(center.split(',')[0]) - 0.03}%2C${parseFloat(center.split(',')[1]) + 0.05}%2C${parseFloat(center.split(',')[0]) + 0.03}&layer=mapnik&marker=${center}`}
          className="w-full"
        />
        <a
          href={`https://www.openstreetmap.org/?mlat=${lat || 42.985}&mlon=${lng || 47.505}#map=${zoom}/${center}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-1.5 border-t border-neutral-100 bg-white px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
        >
          <Navigation className="h-4 w-4" aria-hidden />
          Открыть на карте
        </a>
      </div>
    </section>
  );
}
