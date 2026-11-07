'use client';

import type { ListingListItem } from '@avto05/types';
import { cn } from '@avto05/ui';
import { ArrowRight, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';

import { ThemedHomeListingCard } from './ThemedHomeListingCard';

import { useTheme } from '@/contexts/ThemeContext';

interface ThemedFreshSectionProps {
  items: ListingListItem[];
  /** null — сервер не отдал следующую страницу, догружать нечего. */
  nextCursor?: string | null;
  title: string;
  viewAllText: string;
  emptyText: string;
  loadErrorText?: string;
  loadMoreText?: string;
}

interface ListingPage {
  items: ListingListItem[];
  page: { nextCursor: string | null };
}

const PAGE_SIZE = 12;

function listingsUrl(cursor: string): string {
  const base = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/v1').replace(/\/$/, '');
  const params = new URLSearchParams({ limit: String(PAGE_SIZE), sort: 'DATE_DESC', cursor });
  return `${base}/listings?${params.toString()}`;
}

/**
 * Лента главной с догрузкой по скроллу. Первая страница приходит с сервера
 * (SSR/ISR — поисковик видит объявления), дальше подгружаем по курсору,
 * когда сентинел подходит к вьюпорту. Кнопка — фолбэк, если IO не сработал.
 */
export function ThemedFreshSection({
  items,
  nextCursor = null,
  title,
  viewAllText,
  emptyText,
  loadErrorText = 'Не удалось загрузить ленту. Попробуйте ещё раз.',
  loadMoreText = 'Показать ещё',
}: ThemedFreshSectionProps) {
  const { theme } = useTheme();
  const isMountains = theme === 'mountains';

  const [loaded, setLoaded] = useState<ListingListItem[]>(items);
  const [cursor, setCursor] = useState<string | null>(nextCursor);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const loadingRef = useRef(false);

  const loadMore = useCallback(async () => {
    if (!cursor || loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    setFailed(false);
    try {
      const res = await fetch(listingsUrl(cursor), { headers: { accept: 'application/json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as ListingPage;
      setLoaded((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        return [...prev, ...data.items.filter((item) => !seen.has(item.id))];
      });
      setCursor(data.page.nextCursor);
    } catch {
      setFailed(true);
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [cursor]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !cursor || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore();
      },
      { rootMargin: '600px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [cursor, loadMore]);

  return (
    <section
      className={cn('container-content w-full py-4 sm:py-8', isMountains && 'py-8 sm:py-12')}
    >
      <div
        className={cn('mb-3 flex items-end justify-between gap-4 sm:mb-5', isMountains && 'mb-6')}
      >
        <h2 className="section-title text-base font-semibold text-neutral-900 sm:text-xl lg:text-2xl">{title}</h2>
        <Link
          href="/search"
          className={cn(
            'group inline-flex shrink-0 items-center gap-1 text-xs font-semibold transition-colors sm:gap-1.5 sm:text-sm',
            isMountains
              ? 'text-theme-blue-600 hover:text-theme-blue-700'
              : 'text-brand-red-600 hover:text-brand-red-700',
          )}
        >
          {viewAllText}
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </Link>
      </div>

      {loaded.length > 0 ? (
        <>
          <div
            className={cn(
              'grid grid-cols-2 gap-2.5 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4',
              isMountains && 'gap-3 sm:gap-6',
            )}
          >
            {loaded.map((item, idx) => (
              <ThemedHomeListingCard key={item.id} item={item} priority={idx < 2} index={idx} />
            ))}
          </div>

          <div ref={sentinelRef} aria-hidden className="h-px w-full" />

          <div className="mt-4 flex justify-center">
            {cursor ? (
              <button
                type="button"
                onClick={() => void loadMore()}
                disabled={loading}
                className={cn(
                  'inline-flex h-12 items-center gap-2 rounded-lg px-5 text-sm font-semibold transition-colors',
                  isMountains
                    ? 'bg-theme-blue-50 text-theme-blue-700 hover:bg-theme-blue-100'
                    : 'bg-neutral-100 text-neutral-800 hover:bg-neutral-200',
                  loading && 'cursor-wait opacity-70',
                )}
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                {loading ? 'Загружаем…' : loadMoreText}
              </button>
            ) : null}
          </div>

          {failed ? (
            <p className="mt-2 text-center text-xs text-brand-red-600" role="alert">
              {loadErrorText}
            </p>
          ) : null}
        </>
      ) : (
        <p
          className={cn(
            'rounded-lg border border-dashed bg-white p-8 text-center text-sm',
            isMountains
              ? 'border-theme-blue-200 text-theme-blue-500'
              : 'border-neutral-200 text-neutral-500',
          )}
        >
          {emptyText}
        </p>
      )}
    </section>
  );
}
