export interface CitySelection {
  id?: string;
  name: string;
  regionId?: string;
  regionName?: string;
  regionIso?: string;
}

export const CITY_COOKIE = 'avto05_city';
export const CITY_CHANGED_EVENT = 'avto05:city-changed';

export const DEFAULT_CITY: CitySelection = {
  name: 'Махачкала',
  regionName: 'Республика Дагестан',
  regionIso: 'RU-DA',
};

export function parseCityCookie(raw: string | undefined): CitySelection {
  if (!raw) return DEFAULT_CITY;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as CitySelection;
    if (parsed && typeof parsed.name === 'string') return parsed;
  } catch {
    // старый/битый cookie — игнорируем
  }
  return DEFAULT_CITY;
}

export function readCityCookie(): CitySelection {
  if (typeof document === 'undefined') return DEFAULT_CITY;
  const match = document.cookie.split('; ').find((row) => row.startsWith(`${CITY_COOKIE}=`));
  if (!match) return DEFAULT_CITY;
  return parseCityCookie(match.slice(CITY_COOKIE.length + 1));
}

export function saveCity(city: CitySelection): void {
  if (typeof document === 'undefined') return;
  const maxAge = 365 * 24 * 60 * 60;
  document.cookie = `${CITY_COOKIE}=${encodeURIComponent(JSON.stringify(city))}; Path=/; Max-Age=${maxAge}; SameSite=Lax`;
  try {
    localStorage.setItem(CITY_COOKIE, JSON.stringify(city));
  } catch {
    // localStorage может быть недоступен — cookie уже записан
  }
  window.dispatchEvent(new CustomEvent(CITY_CHANGED_EVENT, { detail: city }));
}
