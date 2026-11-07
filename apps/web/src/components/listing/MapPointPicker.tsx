'use client';

import { Button, cn } from '@avto05/ui';
import { MapPin, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

// Минимальная типизация Yandex Maps JS API 2.1: описаны только используемые
// методы, чтобы не тянуть @types и не использовать any на границе SDK.
interface YandexMapEvent {
  get(name: string): unknown;
}

interface YandexPlacemark {
  geometry: { setCoordinates(coordinates: number[]): void };
}

interface YandexMap {
  events: { add(name: string, handler: (event: YandexMapEvent) => void): void };
  geoObjects: { add(object: YandexPlacemark): void; removeAll(): void };
  destroy(): void;
}

interface YandexApi {
  ready: (onReady: () => void, onError?: (error: unknown) => void) => void;
  Map: new (
    container: HTMLElement,
    options: { center: number[]; zoom: number; controls?: string[] },
  ) => YandexMap;
  Placemark: new (
    coordinates: number[],
    properties?: Record<string, unknown>,
    options?: Record<string, unknown>,
  ) => YandexPlacemark;
}

declare global {
  interface Window {
    ymaps?: YandexApi;
  }
}

const DEFAULT_CENTER: [number, number] = [42.985, 47.505];
const MAP_ZOOM = 14;
const PLACEMARK_PRESET = 'islands#redDotIcon';

let scriptPromise: Promise<YandexApi> | null = null;

function loadYandexApi(apiKey: string): Promise<YandexApi> {
  if (typeof window === 'undefined') return Promise.reject(new Error('window_is_unavailable'));
  if (window.ymaps) return Promise.resolve(window.ymaps);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<YandexApi>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://api-maps.yandex.ru/2.1/?apikey=' + encodeURIComponent(apiKey) + '&lang=ru_RU';
    script.async = true;
    script.onload = () => {
      const api = window.ymaps;
      if (!api) {
        reject(new Error('ymaps_is_unavailable'));
        return;
      }
      api.ready(
        () => resolve(api),
        (error) => reject(error instanceof Error ? error : new Error('ymaps_ready_failed')),
      );
    };
    script.onerror = () => reject(new Error('yandex_maps_script_failed'));
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    // Неудачную попытку не кэшируем: следующее открытие попробует снова.
    scriptPromise = null;
    throw error;
  });

  return scriptPromise;
}

function isPoint(value: unknown): value is [number, number] {
  if (!Array.isArray(value) || value.length < 2) return false;
  const lat = Number(value[0]);
  const lng = Number(value[1]);
  return (
    Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180
  );
}

function formatPoint(lat: number, lng: number): string {
  return lat.toFixed(5) + ', ' + lng.toFixed(5);
}

export interface MapPointPickerLabels {
  open: string;
  loading: string;
  hint: string;
  reset: string;
  error: string;
  selected: string;
}

export interface MapPointPickerProps {
  /** Публичный ключ JavaScript API. Пустая строка — виджет не рендерится. */
  apiKey: string;
  /** Центр карты до выбора точки (например, координаты выбранного города). */
  center?: [number, number] | null;
  initialPoint?: { lat: number; lng: number } | null;
  labels: MapPointPickerLabels;
  onPointChange: (point: { lat: number; lng: number } | null) => void;
  /** На редактировании точку пока скрыть нельзя — API не принимает null в PATCH. */
  canReset?: boolean;
  className?: string;
}

export function MapPointPicker({
  apiKey,
  center,
  initialPoint,
  labels,
  onPointChange,
  canReset = true,
  className,
}: MapPointPickerProps) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(initialPoint ?? null);
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<YandexMap | null>(null);
  const onPointChangeRef = useRef(onPointChange);
  const centerRef = useRef(center);
  const pointRef = useRef(point);

  onPointChangeRef.current = onPointChange;
  centerRef.current = center;
  pointRef.current = point;

  useEffect(() => {
    if (!open || !apiKey) return undefined;
    let cancelled = false;
    setStatus('loading');

    loadYandexApi(apiKey)
      .then((api) => {
        const container = containerRef.current;
        if (cancelled || !container) return;
        const start: [number, number] = pointRef.current
          ? [pointRef.current.lat, pointRef.current.lng]
          : (centerRef.current ?? DEFAULT_CENTER);
        const map = new api.Map(container, {
          center: start,
          zoom: MAP_ZOOM,
          controls: ['zoomControl'],
        });
        mapRef.current = map;

        let placemark: YandexPlacemark | null = null;
        const placePoint = (coordinates: [number, number]): void => {
          if (!placemark) {
            placemark = new api.Placemark(
              coordinates,
              {},
              { preset: PLACEMARK_PRESET, draggable: false },
            );
            map.geoObjects.add(placemark);
          } else {
            placemark.geometry.setCoordinates(coordinates);
          }
        };

        if (pointRef.current) placePoint([pointRef.current.lat, pointRef.current.lng]);
        map.events.add('click', (event) => {
          const coordinates = event.get('coords');
          if (!isPoint(coordinates)) return;
          placePoint(coordinates);
          const next = { lat: coordinates[0], lng: coordinates[1] };
          setPoint(next);
          onPointChangeRef.current(next);
        });
        if (!cancelled) setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });

    return () => {
      cancelled = true;
      mapRef.current?.destroy();
      mapRef.current = null;
    };
  }, [open, apiKey]);

  if (!apiKey) return null;

  const resetPoint = (): void => {
    mapRef.current?.geoObjects.removeAll();
    setPoint(null);
    onPointChangeRef.current(null);
  };

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          <MapPin className="mr-1.5 h-4 w-4" aria-hidden />
          {open ? labels.hint : labels.open}
        </Button>
        {point && canReset ? (
          <button
            type="button"
            onClick={resetPoint}
            className="inline-flex items-center gap-1 text-sm text-neutral-500 hover:text-neutral-900"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
            {labels.reset}
          </button>
        ) : null}
        {point ? (
          <span className="text-sm text-neutral-600">
            {labels.selected}: {formatPoint(point.lat, point.lng)}
          </span>
        ) : null}
      </div>

      {open ? (
        <div className="overflow-hidden rounded-md border border-neutral-200">
          <div
            ref={containerRef}
            role="application"
            aria-label={labels.open}
            // Высоту задаём inline: класс h-64 из Tailwind мог не попасть в
            // собранный CSS на dev-стенде, а нулевая высота ломает инициализацию
            // карты (Яндекс копирует размер контейнера в момент создания).
            className="w-full bg-neutral-100"
            style={{ height: 256 }}
            data-testid="map-point-picker"
          />
          <p className="border-t border-neutral-100 bg-white px-3 py-2 text-xs text-neutral-500" role="status">
            {status === 'loading' ? labels.loading : null}
            {status === 'ready' ? labels.hint : null}
            {status === 'error' ? labels.error : null}
          </p>
        </div>
      ) : null}
    </div>
  );
}
