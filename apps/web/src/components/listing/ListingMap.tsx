import { cn } from '@avto05/ui';
import { Navigation } from 'lucide-react';

import { buildMapView, type MapLocation } from '@/lib/map';

export interface ListingMapProps {
  location: MapLocation;
  /** Заголовок iframe — требование доступности. */
  title: string;
  /** Текст ссылки «Открыть на карте». */
  openLabel: string;
  className?: string;
}

/**
 * Карта объявления через публичную встройку Яндекс.Карт: API-ключ не нужен.
 * Рендерится и на сервере (карточка объявления), и в форме подачи (превью).
 */
export function ListingMap({ location, title, openLabel, className }: ListingMapProps) {
  const view = buildMapView(location);
  if (!view) return null;

  return (
    <div
      className={cn('overflow-hidden rounded-md border border-neutral-100 shadow-sm', className)}
    >
      <iframe
        title={title}
        src={view.embedUrl}
        height={250}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        allowFullScreen
        className="block w-full border-0"
      />
      <a
        href={view.externalUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-center gap-1.5 border-t border-neutral-100 bg-white px-4 py-2 text-sm font-medium text-brand-red-600 hover:bg-brand-red-50"
      >
        <Navigation className="h-4 w-4" aria-hidden />
        {openLabel}
      </a>
    </div>
  );
}
