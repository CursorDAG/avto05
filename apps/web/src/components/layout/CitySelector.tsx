'use client';

import type { CityDto, RegionDto } from '@avto05/types';
import { ChevronDown, Crosshair, MapPin, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { catalogApi } from '@/lib/api/catalog';
import {
  CITY_CHANGED_EVENT,
  DEFAULT_CITY,
  readCityCookie,
  saveCity,
  type CitySelection,
} from '@/lib/city';

interface NearestCity {
  city: CityDto;
  regionName: string;
  regionIso: string;
  distanceKm: number;
}

export function CitySelector() {
  const [city, setCity] = useState<CitySelection>(DEFAULT_CITY);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'menu' | 'confirm'>('menu');
  const [detected, setDetected] = useState<NearestCity | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CityDto[]>([]);
  const [searching, setSearching] = useState(false);
  const [regions, setRegions] = useState<RegionDto[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setCity(readCityCookie());
    const sync = (): void => setCity(readCityCookie());
    window.addEventListener(CITY_CHANGED_EVENT, sync as EventListener);
    return () => window.removeEventListener(CITY_CHANGED_EVENT, sync as EventListener);
  }, []);

  useEffect(() => {
    let cancelled = false;
    catalogApi
      .regions()
      .then((res) => {
        if (cancelled) return;
        setRegions(res.items);
      })
      .catch(() => {
        // без регионов ручной выбор всё равно работает по названию города
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 50);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(timer);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const value = query.trim();
    if (value.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setSearching(true);
      catalogApi
        .searchCities(value, undefined, 8)
        .then((res) => {
          if (!cancelled) setResults(res.items);
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  const regionName = (regionId: string | undefined): string | undefined =>
    regions.find((region) => region.id === regionId)?.name;

  function choose(next: CitySelection): void {
    saveCity(next);
    setCity(next);
    setOpen(false);
    setMode('menu');
    setDetected(null);
    setQuery('');
    setResults([]);
    setError('');
  }

  function detect(): void {
    setError('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Браузер не поддерживает геолокацию — выберите город вручную.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        catalogApi
          .nearestCity(position.coords.latitude, position.coords.longitude)
          .then((res) => {
            setDetected(res);
            setMode('confirm');
          })
          .catch(() => setError('Не удалось определить город. Выберите его вручную.'))
          .finally(() => setLocating(false));
      },
      (geoError) => {
        setLocating(false);
        setError(
          geoError.code === geoError.PERMISSION_DENIED
            ? 'Доступ к геопозиции запрещён. Выберите город вручную.'
            : 'Не удалось получить геопозицию. Выберите город вручную.',
        );
      },
      { timeout: 10000, maximumAge: 300000 },
    );
  }

  function selectCity(item: CityDto): void {
    choose({
      id: item.id,
      name: item.name,
      regionId: item.regionId,
      regionName: regionName(item.regionId),
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setMode('menu');
          setError('');
        }}
        aria-label={`Ваш город: ${city.name}. Изменить`}
        className="inline-flex h-8 items-center gap-1 rounded-full px-2 text-sm text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900"
      >
        <MapPin className="h-4 w-4 text-theme-blue-600" aria-hidden />
        <span className="hidden truncate sm:inline" style={{ maxWidth: 144 }}>
          {city.name}
        </span>
        <ChevronDown className="hidden h-3.5 w-3.5 text-neutral-400 sm:block" aria-hidden />
      </button>

      {open && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="fixed inset-0 z-50"
              style={{ zIndex: 60 }}
              role="dialog"
              aria-modal="true"
              aria-label="Выбор города"
            >
              <button
                type="button"
                aria-label="Закрыть"
                className="absolute inset-0 bg-neutral-900/50"
                onClick={() => setOpen(false)}
              />
              <div
                className="absolute inset-x-3 bottom-3 overflow-y-auto rounded-xl bg-white p-4 shadow-lg sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-24 sm:w-80 sm:-translate-x-1/2"
                style={{ maxHeight: '85vh' }}
              >
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-neutral-900">Ваш город</h2>
                    <p className="mt-0.5 text-sm text-neutral-500">
                      Сейчас: {city.name}
                      {city.regionName ? `, ${city.regionName}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Закрыть"
                    className="rounded-full p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
                  >
                    <X className="h-5 w-5" aria-hidden />
                  </button>
                </div>

                {error ? (
                  <p className="mb-3 rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-700">
                    {error}
                  </p>
                ) : null}

                {mode === 'confirm' && detected ? (
                  <div className="flex flex-col gap-3">
                    <p className="text-sm text-neutral-700">
                      Определили: <strong>{detected.city.name}</strong>, {detected.regionName}
                      {detected.distanceKm <= 30 ? ` (${detected.distanceKm} км)` : ''}. Это ваш
                      город?
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        choose({
                          id: detected.city.id,
                          name: detected.city.name,
                          regionId: detected.city.regionId,
                          regionName: detected.regionName,
                          regionIso: detected.regionIso,
                        })
                      }
                      className="inline-flex h-10 items-center justify-center rounded-lg bg-theme-blue-700 px-4 text-sm font-semibold text-white hover:bg-theme-blue-800"
                    >
                      Да, это мой город
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('menu');
                        setDetected(null);
                      }}
                      className="inline-flex h-10 items-center justify-center rounded-lg border border-neutral-200 px-4 text-sm font-medium text-neutral-700 hover:border-theme-blue-300 hover:text-theme-blue-700"
                    >
                      Выбрать вручную
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <button
                      type="button"
                      onClick={detect}
                      disabled={locating}
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-theme-blue-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-theme-blue-800 disabled:opacity-60"
                    >
                      <Crosshair className="h-4 w-4" aria-hidden />
                      {locating ? 'Определяем…' : 'Определить местоположение'}
                    </button>

                    <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-neutral-400">
                      <span className="h-px flex-1 bg-neutral-100" />
                      или вручную
                      <span className="h-px flex-1 bg-neutral-100" />
                    </div>

                    <label className="relative block">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400"
                        aria-hidden
                      />
                      <input
                        ref={inputRef}
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Начните вводить город"
                        className="h-10 w-full rounded-lg border border-neutral-200 bg-white pl-9 pr-3 text-sm text-neutral-900 outline-none placeholder:text-neutral-400 focus:border-theme-blue-400 focus:ring-2 focus:ring-theme-blue-100"
                      />
                    </label>

                    {query.trim().length >= 2 ? (
                      <ul
                        className="overflow-y-auto rounded-lg border border-neutral-100"
                        style={{ maxHeight: 240 }}
                      >
                        {searching && results.length === 0 ? (
                          <li className="px-3 py-2 text-sm text-neutral-500">Ищем…</li>
                        ) : null}
                        {!searching && results.length === 0 ? (
                          <li className="px-3 py-2 text-sm text-neutral-500">Ничего не найдено</li>
                        ) : null}
                        {results.map((item) => (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => selectCity(item)}
                              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-neutral-50"
                            >
                              <span className="truncate text-neutral-900">{item.name}</span>
                              <span className="shrink-0 text-xs text-neutral-400">
                                {regionName(item.regionId) ?? ''}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          const dagestan = regions.find((region) => region.iso === 'RU-DA');
                          choose({
                            ...DEFAULT_CITY,
                            regionId: dagestan?.id,
                            regionName: dagestan?.name ?? DEFAULT_CITY.regionName,
                          });
                        }}
                        className="flex items-center justify-between rounded-lg border border-neutral-100 px-3 py-2 text-left text-sm hover:bg-neutral-50"
                      >
                        <span className="text-neutral-700">Махачкала</span>
                        <span className="text-xs text-neutral-400">Республика Дагестан</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
