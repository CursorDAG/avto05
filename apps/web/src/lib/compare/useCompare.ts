'use client';

import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'avto05:compare';
export const COMPARE_MAX = 4;

type Subscriber = (ids: string[]) => void;
const subscribers = new Set<Subscriber>();

function readStorage(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((v): v is string => typeof v === 'string' && v.length > 0)
      .slice(0, COMPARE_MAX);
  } catch {
    return [];
  }
}

function writeStorage(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // quota exceeded / private mode — игнорируем
  }
  for (const sub of subscribers) sub(ids);
}

export interface UseCompareResult {
  ids: string[];
  count: number;
  hydrated: boolean;
  has: (id: string) => boolean;
  add: (id: string) => boolean;
  remove: (id: string) => void;
  toggle: (id: string) => boolean;
  clear: () => void;
  isFull: boolean;
}

export function useCompare(): UseCompareResult {
  const [ids, setIds] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setIds(readStorage());
    setHydrated(true);
    const sub: Subscriber = (next) => setIds(next);
    subscribers.add(sub);
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      setIds(readStorage());
    };
    window.addEventListener('storage', onStorage);
    return () => {
      subscribers.delete(sub);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const has = useCallback((id: string) => ids.includes(id), [ids]);

  const add = useCallback(
    (id: string): boolean => {
      const current = readStorage();
      if (current.includes(id)) return false;
      if (current.length >= COMPARE_MAX) return false;
      writeStorage([...current, id]);
      return true;
    },
    [],
  );

  const remove = useCallback((id: string) => {
    const current = readStorage();
    if (!current.includes(id)) return;
    writeStorage(current.filter((x) => x !== id));
  }, []);

  const toggle = useCallback(
    (id: string): boolean => {
      if (readStorage().includes(id)) {
        remove(id);
        return false;
      }
      return add(id);
    },
    [add, remove],
  );

  const clear = useCallback(() => {
    writeStorage([]);
  }, []);

  return {
    ids,
    count: ids.length,
    hydrated,
    has,
    add,
    remove,
    toggle,
    clear,
    isFull: ids.length >= COMPARE_MAX,
  };
}
