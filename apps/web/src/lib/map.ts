/**
 * Билдеры ссылок на карту объявления.
 *
 * Карта — публичная встройка Яндекс.Карт (map-widget): API-ключ не нужен.
 * Если в объявлении есть координаты — показываем точку, иначе ищем место по
 * строке «адрес, город, регион» средствами Яндекса (своего геокодера в проекте
 * нет). Файл чистый (без DOM и React): используется и в server-компонентах, и в
 * форме создания.
 */

export interface MapLocation {
  lat?: number | null;
  lng?: number | null;
  /** Адрес или ориентир — свободный текст из объявления. */
  address?: string | null;
  cityName?: string | null;
  regionName?: string | null;
}

export interface MapView {
  /** URL iframe-встройки карты. */
  embedUrl: string;
  /** Ссылка «Открыть на карте» на полную Яндекс.Карту. */
  externalUrl: string;
  /** true — точка по координатам, false — поиск по адресу/городу. */
  exact: boolean;
}

const YANDEX_WIDGET_BASE = 'https://yandex.ru/map-widget/v1/';
const YANDEX_MAPS_BASE = 'https://yandex.ru/maps/';

function hasCoordinates(
  location: MapLocation,
): location is MapLocation & { lat: number; lng: number } {
  return (
    typeof location.lat === 'number' &&
    Number.isFinite(location.lat) &&
    typeof location.lng === 'number' &&
    Number.isFinite(location.lng)
  );
}

/** Текст для поиска по карте: адрес, затем город и регион. */
export function buildMapSearchText(location: MapLocation): string | null {
  const parts = [location.address, location.cityName, location.regionName]
    .map((value) => value?.trim() ?? '')
    .filter((value) => value.length > 0);
  return parts.length > 0 ? parts.join(', ') : null;
}

export function buildMapView(location: MapLocation): MapView | null {
  if (hasCoordinates(location)) {
    // Порядок в ll/pt у Яндекс.Карт — долгота,широта.
    const point = `${location.lng},${location.lat}`;
    const query = `?ll=${point}&z=16&pt=${point},pm2rdm`;
    return {
      embedUrl: `${YANDEX_WIDGET_BASE}${query}`,
      externalUrl: `${YANDEX_MAPS_BASE}${query}`,
      exact: true,
    };
  }

  const text = buildMapSearchText(location);
  if (!text) return null;
  // С адресом ищем точку (z=15), без адреса — показываем город/регион (z=11).
  const zoom = location.address?.trim() ? 15 : 11;
  const query = `?text=${encodeURIComponent(text)}&z=${zoom}`;
  return {
    embedUrl: `${YANDEX_WIDGET_BASE}${query}`,
    externalUrl: `${YANDEX_MAPS_BASE}${query}`,
    exact: false,
  };
}
