'use client';

// [smart-search] Строка поиска с подсказками под полем ввода.
// Подсказки приходят с /search/suggest, который умеет транслит и разговорные
// названия: «веста» находит «LADA Vesta», «бмв» — «BMW», «крузак» — «Land Cruiser».
// Выбор подсказки сразу применяет фильтр, а не просто отправляет текст.

import type { SuggestItemDto } from '@avto05/types';
import { cn } from '@avto05/ui';
import { Search, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';

import { catalogApi } from '@/lib/api/catalog';

const SUGGEST_DEBOUNCE_MS = 180;
const MIN_QUERY_LENGTH = 2;

interface SearchSuggestProps {
  className?: string;
  initialQuery?: string;
  placeholder?: string;
  /** Компактный вариант без рамки — для строки внутри hero-панели. */
  bare?: boolean;
  /** Широкая поисковая полоса страницы поиска. */
  band?: boolean;
  /** Показать кнопку «Найти» (для полосы). */
  withButton?: boolean;
  /** Свой обработчик свободного запроса: на странице поиска сохраняем фильтры. */
  onSearch?: (query: string) => void;
  /** Текущая строка фильтров, которую надо сохранить при выборе подсказки. */
  preserveQuery?: string;
  /** Вызывается после перехода — например, чтобы закрыть мобильную панель. */
  onNavigate?: () => void;
}

interface FlatItem {
  key: string;
  kind: 'suggestion' | 'submit';
  item?: SuggestItemDto;
  text: string;
}

function hrefFor(item: SuggestItemDto, preserveQuery?: string): string {
  const params = new URLSearchParams();
  switch (item.type) {
    case 'BRAND':
      params.set('brandId', item.id);
      break;
    case 'MODEL':
      // [smart-search] Именно фильтр по modelId, а не q=<название>:
      // иначе запрос «LADA (ВАЗ) Priora» уходит текстом, Meilisearch
      // отбрасывает несовпавшее слово «priora» и показывает все LADA.
      if (item.brandId) params.set('brandId', item.brandId);
      params.set('modelId', item.modelId ?? item.id);
      // q нужен только для показа названия модели в пустом состоянии;
      // фильтрацию делает modelId, поэтому лишние слова запроса не «размывают» выдачу.
      params.set('q', item.label);
      break;
    case 'CITY':
      params.set('cityId', item.id);
      if (item.regionId) params.set('regionId', item.regionId);
      break;
  }
  if (preserveQuery) {
    const current = new URLSearchParams(preserveQuery);
    for (const [key, value] of current) {
      // q и пагинацию не тащим: старый запрос конфликтует с выбранной моделью.
      if (key === 'q' || key === 'cursor' || params.has(key)) continue;
      params.set(key, value);
    }
  }
  return `/search?${params.toString()}`;
}

export function SearchSuggest({
  className,
  initialQuery = '',
  placeholder,
  bare = false,
  band = false,
  withButton = false,
  onSearch,
  preserveQuery,
  onNavigate,
}: SearchSuggestProps) {
  const t = useTranslations('search.suggest');
  const router = useRouter();

  const [value, setValue] = useState(initialQuery);
  const [items, setItems] = useState<SuggestItemDto[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);

  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const query = value.trim();

  useEffect(() => {
    setValue(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    if (query.length < MIN_QUERY_LENGTH) {
      setItems([]);
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    const handle = window.setTimeout(() => {
      setLoading(true);
      catalogApi
        .suggest(query)
        .then((res) => {
          if (ctrl.signal.aborted) return;
          setItems(res.items);
          setActiveIdx(-1);
        })
        .catch(() => {
          if (!ctrl.signal.aborted) setItems([]);
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setLoading(false);
        });
    }, SUGGEST_DEBOUNCE_MS);
    return () => {
      ctrl.abort();
      window.clearTimeout(handle);
    };
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent): void => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const flat = useMemo<FlatItem[]>(() => {
    const rows: FlatItem[] = items.map((item) => ({
      key: `${item.type}-${item.id}`,
      kind: 'suggestion',
      item,
      text: item.label,
    }));
    if (query.length >= MIN_QUERY_LENGTH) {
      rows.push({ key: 'submit', kind: 'submit', text: query });
    }
    return rows;
  }, [items, query]);

  const submitQuery = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (onSearch) {
        onSearch(trimmed);
        setOpen(false);
        onNavigate?.();
        return;
      }
      const params = new URLSearchParams();
      if (trimmed) params.set('q', trimmed);
      router.push(`/search${params.size ? `?${params.toString()}` : ''}`);
      setOpen(false);
      onNavigate?.();
    },
    [onNavigate, onSearch, router],
  );

  const choose = useCallback(
    (row: FlatItem) => {
      if (row.kind === 'submit') {
        submitQuery(row.text);
        return;
      }
      if (!row.item) return;
      router.push(hrefFor(row.item, preserveQuery));
      setOpen(false);
      onNavigate?.();
    },
    [onNavigate, preserveQuery, router, submitQuery],
  );

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const active = activeIdx >= 0 ? flat[activeIdx] : undefined;
    if (active) choose(active);
    else submitQuery(value);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActiveIdx((i) => Math.min(flat.length - 1, i + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIdx((i) => Math.max(-1, i - 1));
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  };

  const activeDescendant =
    open && activeIdx >= 0 && flat[activeIdx] ? `${listId}-opt-${activeIdx}` : undefined;

  let lastGroup: string | null = null;

  return (
    <div ref={rootRef} className={cn('relative w-full', className)}>
      <form role="search" onSubmit={onSubmit} className="w-full">
        <div
          className={cn(
            'flex w-full items-center gap-2',
            band
              ? 'h-12 rounded-xl border border-neutral-200 bg-white px-4 shadow-md transition-shadow focus-within:border-theme-blue-300 focus-within:shadow-lg focus-within:ring-2 focus-within:ring-theme-blue-100'
              : bare
                ? 'h-12'
                : 'h-10 rounded-xl border border-neutral-200 bg-neutral-50 px-3 transition-colors focus-within:border-neutral-300 focus-within:bg-white focus-within:ring-2 focus-within:ring-focus focus-within:ring-offset-1',
          )}
        >
          <Search
            aria-hidden
            className={cn(
              'shrink-0',
              bare || band ? 'h-5 w-5 text-theme-blue-600' : 'h-4 w-4 text-neutral-500',
            )}
          />
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={activeDescendant}
            value={value}
            placeholder={placeholder ?? t('hint')}
            aria-label={placeholder ?? t('hint')}
            autoComplete="off"
            className={cn(
              'h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-neutral-400',
              band
                ? 'text-sm text-neutral-900 sm:text-base'
                : bare
                  ? 'text-base font-medium text-neutral-900'
                  : 'text-sm',
            )}
            onChange={(e) => {
              setValue(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
          />
          {value ? (
            <button
              type="button"
              aria-label={t('clear')}
              onClick={() => {
                setValue('');
                setItems([]);
                inputRef.current?.focus();
              }}
              className="shrink-0 rounded-full p-0.5 text-neutral-400 transition-colors hover:text-neutral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <X aria-hidden className="h-4 w-4" />
            </button>
          ) : null}
          {withButton ? (
            <button
              type="submit"
              className="ml-1 inline-flex h-10 shrink-0 items-center justify-center rounded-lg bg-theme-blue-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-theme-blue-800"
            >
              {t('submit')}
            </button>
          ) : null}
        </div>
      </form>

      {open ? (
        <div
          id={listId}
          role="listbox"
          className={cn(
            'absolute top-full z-30 max-h-80 overflow-auto rounded-xl border border-neutral-200 bg-white py-1',
            band
              ? 'left-0 right-auto mt-2 w-full max-w-2xl shadow-lg'
              : bare
                ? 'left-0 right-auto mt-2 w-full max-w-xl shadow-lg'
                : 'left-0 right-0 mt-1 shadow-lg',
          )}
        >
          {query.length < MIN_QUERY_LENGTH ? (
            <div className="px-3 py-2 text-sm text-neutral-500">{t('hint')}</div>
          ) : loading && items.length === 0 ? (
            <div className="px-3 py-2 text-sm text-neutral-500">{t('loading')}</div>
          ) : (
            <>
              {items.length === 0 && !loading ? (
                <div className="px-3 py-2 text-sm text-neutral-500">{t('empty')}</div>
              ) : null}
              {flat.map((row, idx) => {
                const active = idx === activeIdx;
                const baseClass = cn(
                  'flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm',
                  active
                    ? bare
                      ? 'bg-theme-blue-50'
                      : 'bg-brand-red-500/10'
                    : 'hover:bg-neutral-50',
                );

                if (row.kind === 'submit') {
                  return (
                    <button
                      key={row.key}
                      id={`${listId}-opt-${idx}`}
                      role="option"
                      aria-selected={active}
                      type="button"
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => choose(row)}
                      className={cn(
                        baseClass,
                        'border-t border-neutral-100 font-medium',
                        bare ? 'text-theme-blue-700' : 'text-brand-red-700',
                      )}
                    >
                      <span className="truncate">{t('searchFor', { query: row.text })}</span>
                    </button>
                  );
                }

                const item = row.item!;
                const group =
                  item.type === 'BRAND'
                    ? t('groupBrand')
                    : item.type === 'MODEL'
                      ? t('groupModel')
                      : t('groupCity');
                const showHeader = group !== lastGroup;
                lastGroup = group;

                return (
                  <div key={row.key}>
                    {showHeader ? (
                      <div className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-neutral-400">
                        {group}
                      </div>
                    ) : null}
                    <button
                      id={`${listId}-opt-${idx}`}
                      role="option"
                      aria-selected={active}
                      type="button"
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => choose(row)}
                      className={baseClass}
                    >
                      <span className="truncate">{item.label}</span>
                      {item.secondaryLabel ? (
                        <span className="shrink-0 text-xs text-neutral-500">{item.secondaryLabel}</span>
                      ) : null}
                    </button>
                  </div>
                );
              })}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
