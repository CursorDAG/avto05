'use client';

import type { CityDto } from '@avto05/types';
import { cn } from '@avto05/ui';
import { useTranslations } from 'next-intl';
import { type KeyboardEvent, useCallback, useEffect, useId, useRef, useState } from 'react';

import { catalogApi } from '@/lib/api/catalog';

/**
 * Минимум, который нужен комбобоксу и его потребителям. Популярные города
 * приходят урезанным DTO (без type/lat/lng), поэтому тип структурный:
 * и CityDto, и CityPopularDto ему соответствуют.
 */
export type CityOption = Pick<CityDto, 'id' | 'name' | 'regionId'> & {
  type?: CityDto['type'];
  /** Координаты есть у полного CityDto из поиска; у популярных городов их может не быть. */
  lat?: CityDto['lat'];
  lng?: CityDto['lng'];
};

export interface CityComboboxProps {
  regionId: string | undefined;
  value: string | undefined;
  onChange: (cityId: string, city: CityOption | null) => void;
  invalid?: boolean;
  placeholder?: string;
  /** Название уже выбранного города — для формы редактирования. */
  initialLabel?: string;
}

const inputClass = cn(
  'flex h-10 w-full rounded-md border bg-white px-3 text-base text-neutral-900',
  'transition-colors duration-micro',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
  'disabled:cursor-not-allowed disabled:bg-neutral-50 disabled:text-neutral-400',
);

function highlight(name: string, q: string): Array<{ text: string; match: boolean }> {
  if (!q) return [{ text: name, match: false }];
  const lower = name.toLowerCase();
  const needle = q.toLowerCase();
  const idx = lower.indexOf(needle);
  if (idx < 0) return [{ text: name, match: false }];
  return [
    { text: name.slice(0, idx), match: false },
    { text: name.slice(idx, idx + q.length), match: true },
    { text: name.slice(idx + q.length), match: false },
  ];
}

export function CityCombobox({
  regionId,
  value,
  onChange,
  invalid,
  placeholder,
  initialLabel,
}: CityComboboxProps) {
  const t = useTranslations('listing.create');
  const tType = useTranslations('listing.create.settlementType');

  const [query, setQuery] = useState('');
  const [items, setItems] = useState<CityOption[]>([]);
  const [popularCities, setPopularCities] = useState<CityOption[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [selectedLabel, setSelectedLabel] = useState<string>('');

  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!value) {
      setSelectedLabel('');
      setQuery('');
      return;
    }
    if (initialLabel && !selectedLabel) {
      setSelectedLabel(initialLabel);
      setQuery(initialLabel);
    }
  }, [initialLabel, selectedLabel, value]);

  // Загрузка популярных городов при открытии
  useEffect(() => {
    if (!open || popularCities.length > 0) return;
    catalogApi
      .popularCities(undefined, 10)
      .then((res) => {
        setPopularCities(res.items);
      })
      .catch(() => {
        setPopularCities([]);
      });
  }, [open, popularCities.length]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent): void => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 1) {
      // Показываем популярные города если запрос пустой
      setItems(popularCities);
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    const handle = window.setTimeout(() => {
      setLoading(true);
      catalogApi
        .searchCities(q, regionId || undefined, 20)
        .then((res) => {
          if (ctrl.signal.aborted) return;
          setItems(res.items);
          setActiveIdx(0);
        })
        .catch(() => {
          if (!ctrl.signal.aborted) setItems([]);
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setLoading(false);
        });
    }, 180);
    return () => {
      ctrl.abort();
      window.clearTimeout(handle);
    };
  }, [query, regionId, popularCities]);

  const commit = useCallback(
    (city: CityOption) => {
      const label = city.name;
      setSelectedLabel(label);
      setQuery(label);
      onChange(city.id, city);
      setOpen(false);
    },
    [onChange],
  );

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      if (items[activeIdx]) {
        e.preventDefault();
        commit(items[activeIdx]);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && items[activeIdx] ? `${listId}-opt-${activeIdx}` : undefined}
        aria-invalid={invalid ? true : undefined}
        className={cn(inputClass, invalid ? 'border-danger' : 'border-neutral-200')}
        placeholder={placeholder ?? t('placeholder.citySearch')}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          if (selectedLabel && e.target.value !== selectedLabel) {
            setSelectedLabel('');
            onChange('', null);
          }
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        autoComplete="off"
      />
      {open ? (
        <div
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-20 mt-1 max-h-72 overflow-auto rounded-md border border-neutral-200 bg-white shadow-lg"
        >
          {loading ? (
            <div className="px-3 py-2 text-sm text-neutral-500">
              {t('placeholder.citySearchLoading')}
            </div>
          ) : items.length === 0 && query.trim().length >= 1 ? (
            <div className="px-3 py-2 text-sm text-neutral-500">
              {t('placeholder.citySearchEmpty')}
            </div>
          ) : items.length === 0 ? (
            <div className="px-3 py-2 text-sm text-neutral-500">
              {t('placeholder.citySearchHint')}
            </div>
          ) : (
            <>
              {query.trim().length === 0 && items.length > 0 && (
                <div className="border-b border-neutral-100 px-3 py-2 text-xs font-semibold text-neutral-500">
                  Популярные города
                </div>
              )}
              {items.map((city, idx) => {
                const active = idx === activeIdx;
                const parts = highlight(city.name, query);
                const typeLabel = city.type && city.type !== 'CITY' ? tType(city.type) : null;
                return (
                  <button
                    key={city.id}
                    id={`${listId}-opt-${idx}`}
                    role="option"
                    aria-selected={active}
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => commit(city)}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm',
                      active ? 'bg-brand-red-500/10' : 'hover:bg-neutral-50',
                    )}
                  >
                    <span className="truncate">
                      {parts.map((p, i) =>
                        p.match ? (
                          <mark key={i} className="bg-warning-100 text-neutral-900 font-semibold">
                            {p.text}
                          </mark>
                        ) : (
                          <span key={i}>{p.text}</span>
                        ),
                      )}
                    </span>
                    {typeLabel ? (
                      <span className="shrink-0 rounded-sm bg-neutral-100 px-1.5 py-0.5 text-xs text-neutral-600">
                        {typeLabel}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
