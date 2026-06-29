import { useCallback, useEffect, useRef, useState } from "react";

import type { PaginationMeta } from "@avto05/types";

export type InfinitePage<TItem> = {
  items: TItem[];
  page: PaginationMeta;
};

export type UseInfiniteListResult<TItem> = {
  items: TItem[];
  loading: boolean;
  refreshing: boolean;
  loadingMore: boolean;
  error: string | null;
  hasMore: boolean;
  refresh: () => Promise<void>;
  loadMore: () => Promise<void>;
  reload: () => Promise<void>;
};

export function useInfiniteList<TItem>(
  fetcher: (cursor?: string) => Promise<InfinitePage<TItem>>,
  deps: ReadonlyArray<unknown> = [],
): UseInfiniteListResult<TItem> {
  const [items, setItems] = useState<TItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const reload = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setError(null);
    setLoading(true);
    try {
      const res = await fetcherRef.current(undefined);
      setItems(res.items);
      setCursor(res.page.nextCursor);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось загрузить");
    } finally {
      setLoading(false);
      inFlight.current = false;
    }
  }, []);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setError(null);
    setRefreshing(true);
    try {
      const res = await fetcherRef.current(undefined);
      setItems(res.items);
      setCursor(res.page.nextCursor);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось обновить");
    } finally {
      setRefreshing(false);
      inFlight.current = false;
    }
  }, []);

  const loadMore = useCallback(async () => {
    if (inFlight.current || !cursor || loadingMore) return;
    inFlight.current = true;
    setLoadingMore(true);
    try {
      const res = await fetcherRef.current(cursor);
      setItems((prev) => [...prev, ...res.items]);
      setCursor(res.page.nextCursor);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось подгрузить");
    } finally {
      setLoadingMore(false);
      inFlight.current = false;
    }
  }, [cursor, loadingMore]);

  const depsKey = JSON.stringify(deps);
  useEffect(() => {
    reload();
  }, [reload, depsKey]);

  return {
    items,
    loading,
    refreshing,
    loadingMore,
    error,
    hasMore: cursor !== null,
    refresh,
    loadMore,
    reload,
  };
}
