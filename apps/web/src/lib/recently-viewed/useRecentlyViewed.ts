'use client';

import type {
  RecentlyViewedItemDto,
  RecentlyViewedListResponseDto,
  RecentlyViewedSyncResultDto,
} from '@avto05/types';
import { useCallback, useEffect, useState } from 'react';

import { apiFetch, ApiError } from '@/lib/api/client';

const STORAGE_KEY = 'avto05:recently-viewed';
export const RECENTLY_VIEWED_LOCAL_MAX = 20;

export interface LocalEntry {
  id: string;
  viewedAt: number;
}

type Subscriber = (entries: LocalEntry[]) => void;
const subscribers = new Set<Subscriber>();

function readLocal(): LocalEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      window.localStorage.removeItem(STORAGE_KEY);
      return [];
    }
    const out: LocalEntry[] = [];
    for (const v of parsed) {
      if (
        v &&
        typeof v === 'object' &&
        'id' in v &&
        'viewedAt' in v &&
        typeof (v as LocalEntry).id === 'string' &&
        typeof (v as LocalEntry).viewedAt === 'number' &&
        (v as LocalEntry).id.length > 0
      ) {
        out.push({
          id: (v as LocalEntry).id,
          viewedAt: (v as LocalEntry).viewedAt,
        });
      }
    }
    return out.slice(0, RECENTLY_VIEWED_LOCAL_MAX);
  } catch {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    return [];
  }
}

function writeLocal(entries: LocalEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // quota exceeded / private mode — игнорируем
  }
  for (const sub of subscribers) sub(entries);
}

function pushLocalEntry(id: string, viewedAt: number): LocalEntry[] {
  const current = readLocal().filter((e) => e.id !== id);
  current.unshift({ id, viewedAt });
  const trimmed = current.slice(0, RECENTLY_VIEWED_LOCAL_MAX);
  writeLocal(trimmed);
  return trimmed;
}

export interface UseRecentlyViewedLocalResult {
  entries: LocalEntry[];
  items: string[];
  hydrated: boolean;
  push: (id: string) => void;
  remove: (id: string) => void;
  clear: () => void;
}

export function useRecentlyViewedLocal(): UseRecentlyViewedLocalResult {
  const [entries, setEntries] = useState<LocalEntry[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setEntries(readLocal());
    setHydrated(true);
    const sub: Subscriber = (next) => setEntries(next);
    subscribers.add(sub);
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      setEntries(readLocal());
    };
    window.addEventListener('storage', onStorage);
    return () => {
      subscribers.delete(sub);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const push = useCallback((id: string) => {
    pushLocalEntry(id, Date.now());
  }, []);

  const remove = useCallback((id: string) => {
    writeLocal(readLocal().filter((e) => e.id !== id));
  }, []);

  const clear = useCallback(() => {
    writeLocal([]);
  }, []);

  return {
    entries,
    items: entries.map((e) => e.id),
    hydrated,
    push,
    remove,
    clear,
  };
}

export function pushRecentlyViewedLocal(id: string): void {
  pushLocalEntry(id, Date.now());
}

export function clearRecentlyViewedLocal(): void {
  writeLocal([]);
}

export function readRecentlyViewedLocal(): LocalEntry[] {
  return readLocal();
}

const recentlyViewedApi = {
  add: (listingId: string) =>
    apiFetch<void>('/me/recently-viewed', {
      method: 'POST',
      body: JSON.stringify({ listingId }),
    }),
  list: (limit = 20) =>
    apiFetch<RecentlyViewedListResponseDto>(
      `/me/recently-viewed?limit=${encodeURIComponent(String(limit))}`,
      { method: 'GET' },
    ),
  removeOne: (listingId: string) =>
    apiFetch<void>(`/me/recently-viewed/${encodeURIComponent(listingId)}`, {
      method: 'DELETE',
    }),
  clear: () =>
    apiFetch<void>('/me/recently-viewed', { method: 'DELETE' }),
  sync: (items: LocalEntry[]) =>
    apiFetch<RecentlyViewedSyncResultDto>('/me/recently-viewed/sync', {
      method: 'POST',
      body: JSON.stringify({
        items: items.map((e) => ({ listingId: e.id, viewedAt: e.viewedAt })),
      }),
    }),
};

export interface UseRecentlyViewedServerResult {
  items: RecentlyViewedItemDto[];
  total: number;
  loading: boolean;
  error: ApiError | null;
  reload: () => Promise<void>;
  remove: (id: string) => Promise<void>;
  clear: () => Promise<void>;
}

export function useRecentlyViewedServer(
  limit = 20,
): UseRecentlyViewedServerResult {
  const [items, setItems] = useState<RecentlyViewedItemDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await recentlyViewedApi.list(limit);
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      if (err instanceof ApiError) setError(err);
      else throw err;
    } finally {
      setLoading(false);
    }
  }, [limit]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const remove = useCallback(
    async (id: string) => {
      await recentlyViewedApi.removeOne(id);
      await reload();
    },
    [reload],
  );

  const clear = useCallback(async () => {
    await recentlyViewedApi.clear();
    setItems([]);
    setTotal(0);
  }, []);

  return { items, total, loading, error, reload, remove, clear };
}

export function pushRecentlyViewed(
  listingId: string,
  opts: { authenticated: boolean } = { authenticated: false },
): void {
  if (opts.authenticated) {
    void recentlyViewedApi.add(listingId).catch(() => {
      pushRecentlyViewedLocal(listingId);
    });
    return;
  }
  pushRecentlyViewedLocal(listingId);
}

export async function syncLocalRecentlyViewedToServer(): Promise<RecentlyViewedSyncResultDto | null> {
  const local = readRecentlyViewedLocal();
  if (local.length === 0) return null;
  try {
    const res = await recentlyViewedApi.sync(local);
    return res;
  } catch (err) {
    if (err instanceof ApiError) return null;
    throw err;
  }
}

export { recentlyViewedApi };
