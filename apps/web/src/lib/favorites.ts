const STORAGE_KEY = 'avto05.favorites';
const CHANGE_EVENT = 'avto05:favorites-changed';

function read(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function write(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // localStorage недоступен — избранное живёт только в памяти страницы
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function getFavorites(): string[] {
  return read();
}

export function toggleFavorite(shortId: string): void {
  const current = read();
  write(current.includes(shortId) ? current.filter((id) => id !== shortId) : [shortId, ...current]);
}

/**
 * Подписка на изменения избранного: своё событие для вкладки и storage для
 * соседних вкладок. Возвращает функцию отписки.
 */
export function subscribeFavorites(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) callback();
  };
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener('storage', onStorage);
  };
}
