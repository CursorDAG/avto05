'use client';

// [track-W13] Шаг 2 формы запчасти: VIN-подбор + ручные cascading dropdowns
// brand → model → generation → years.
import type { BrandDto, ModelDto, GenerationDto } from '@avto05/types';
import { Button, Input, cn } from '@avto05/ui';
import { Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { catalogApi } from '@/lib/api/catalog';
import { partsApi } from '@/lib/api/parts';

export interface CompatibilityEntry {
  brandId: string;
  modelId?: string;
  generationId?: string;
  yearFrom?: number;
  yearTo?: number;
}

export interface CompatibilityPickerProps {
  brands: BrandDto[];
  value: CompatibilityEntry[];
  onChange: (next: CompatibilityEntry[]) => void;
  invalid?: boolean;
  required?: boolean;
}

const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;

const selectClass = cn(
  'flex h-10 w-full rounded-md border border-neutral-200 bg-white px-3 text-base text-neutral-900',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
  'disabled:cursor-not-allowed disabled:bg-neutral-50 disabled:text-neutral-400',
);

interface RowOptions {
  models: ModelDto[];
  generations: GenerationDto[];
}

export function CompatibilityPicker({
  brands,
  value,
  onChange,
  invalid,
  required,
}: CompatibilityPickerProps) {
  const t = useTranslations('parts.form.compatibility');
  const tVin = useTranslations('parts.form.vin');

  const [vin, setVin] = useState('');
  const [vinStatus, setVinStatus] = useState<
    | { state: 'idle' }
    | { state: 'loading' }
    | { state: 'invalid' }
    | { state: 'notFound' }
    | { state: 'decoded'; brand: string; model: string; year: number | null }
    | { state: 'error' }
  >({ state: 'idle' });

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  function clearVin(): void {
    setVin('');
    setVinStatus({ state: 'idle' });
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (abortRef.current) abortRef.current.abort();
  }

  function onVinInput(raw: string): void {
    const upper = raw.toUpperCase();
    setVin(upper);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (abortRef.current) abortRef.current.abort();
    if (upper.length === 0) {
      setVinStatus({ state: 'idle' });
      return;
    }
    if (!VIN_RE.test(upper)) {
      setVinStatus({ state: 'invalid' });
      return;
    }
    setVinStatus({ state: 'loading' });
    debounceRef.current = setTimeout(async () => {
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      try {
        const res = await partsApi.vehicleByVin(upper, ctrl.signal);
        if (ctrl.signal.aborted) return;
        if (!res) {
          setVinStatus({ state: 'notFound' });
          return;
        }
        const brand = brands.find((b) => b.id === res.brandId);
        setVinStatus({
          state: 'decoded',
          brand: brand?.name ?? res.source.brand,
          model: '—',
          year: res.year,
        });
        const next: CompatibilityEntry = {
          brandId: res.brandId,
          modelId: res.modelId ?? undefined,
          generationId: res.generationId ?? undefined,
          yearFrom: res.year ?? undefined,
          yearTo: res.year ?? undefined,
        };
        onChange([
          next,
          ...value.filter((v) => v.brandId !== res.brandId || v.modelId !== res.modelId),
        ]);
      } catch (_err) {
        if (ctrl.signal.aborted) return;
        setVinStatus({ state: 'error' });
      }
    }, 500);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-md border border-neutral-200 bg-white p-4">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-neutral-700">{tVin('label')}</span>
          <div className="flex gap-2">
            <Input
              placeholder={tVin('placeholder')}
              value={vin}
              maxLength={17}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => onVinInput(e.target.value)}
              data-testid="vin-input"
            />
            {vin.length > 0 ? (
              <Button type="button" variant="secondary" size="md" onClick={clearVin}>
                {tVin('clear')}
              </Button>
            ) : null}
          </div>
        </label>
        <p className="mt-2 text-xs text-neutral-600" role="status" aria-live="polite">
          {vinStatus.state === 'loading' ? '…' : null}
          {vinStatus.state === 'invalid' ? (
            <span className="text-danger">{tVin('invalid')}</span>
          ) : null}
          {vinStatus.state === 'notFound' ? <span>{tVin('notFound')}</span> : null}
          {vinStatus.state === 'error' ? (
            <span className="text-danger">{tVin('notFound')}</span>
          ) : null}
          {vinStatus.state === 'decoded'
            ? tVin('decoded', {
                brand: vinStatus.brand,
                model: vinStatus.model,
                year: vinStatus.year ?? '—',
              })
            : null}
        </p>
      </div>

      {value.length === 0 ? (
        <p className={cn('text-sm', invalid ? 'text-danger' : 'text-neutral-500')}>
          {required && invalid ? t('required') : t('empty')}
        </p>
      ) : null}

      <ul className="flex flex-col gap-3" data-testid="compatibility-list">
        {value.map((entry, index) => (
          <li key={index}>
            <CompatibilityRow
              brands={brands}
              entry={entry}
              onChange={(next) => {
                const arr = value.slice();
                arr[index] = next;
                onChange(arr);
              }}
              onRemove={() => {
                const arr = value.slice();
                arr.splice(index, 1);
                onChange(arr);
              }}
            />
          </li>
        ))}
      </ul>

      <Button
        type="button"
        variant="secondary"
        size="md"
        onClick={() => onChange([...value, { brandId: '' }])}
        data-testid="compatibility-add"
      >
        {t('add')}
      </Button>
    </div>
  );
}

function CompatibilityRow({
  brands,
  entry,
  onChange,
  onRemove,
}: {
  brands: BrandDto[];
  entry: CompatibilityEntry;
  onChange: (next: CompatibilityEntry) => void;
  onRemove: () => void;
}) {
  const t = useTranslations('parts.form.compatibility');
  const [opts, setOpts] = useState<RowOptions>({ models: [], generations: [] });

  useEffect(() => {
    let cancelled = false;
    if (!entry.brandId) {
      setOpts({ models: [], generations: [] });
      return;
    }
    catalogApi
      .models(entry.brandId)
      .then((res) => {
        if (!cancelled) setOpts((p) => ({ ...p, models: res.items }));
      })
      .catch(() => {
        if (!cancelled) setOpts((p) => ({ ...p, models: [] }));
      });
    return () => {
      cancelled = true;
    };
  }, [entry.brandId]);

  useEffect(() => {
    let cancelled = false;
    if (!entry.modelId) {
      setOpts((p) => ({ ...p, generations: [] }));
      return;
    }
    partsApi
      .generations(entry.modelId)
      .then((res) => {
        if (!cancelled) setOpts((p) => ({ ...p, generations: res.items }));
      })
      .catch(() => {
        if (!cancelled) setOpts((p) => ({ ...p, generations: [] }));
      });
    return () => {
      cancelled = true;
    };
  }, [entry.modelId]);

  return (
    <div className="grid grid-cols-1 gap-3 rounded-md border border-neutral-200 bg-white p-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-neutral-700">{t('brand')}</span>
        <select
          className={selectClass}
          value={entry.brandId}
          onChange={(e) =>
            onChange({
              ...entry,
              brandId: e.target.value,
              modelId: undefined,
              generationId: undefined,
            })
          }
          data-testid="compat-brand"
        >
          <option value="">—</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-neutral-700">{t('model')}</span>
        <select
          className={selectClass}
          value={entry.modelId ?? ''}
          disabled={!entry.brandId}
          onChange={(e) =>
            onChange({ ...entry, modelId: e.target.value || undefined, generationId: undefined })
          }
          data-testid="compat-model"
        >
          <option value="">—</option>
          {opts.models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-neutral-700">{t('generation')}</span>
        <select
          className={selectClass}
          value={entry.generationId ?? ''}
          disabled={!entry.modelId}
          onChange={(e) => onChange({ ...entry, generationId: e.target.value || undefined })}
          data-testid="compat-generation"
        >
          <option value="">—</option>
          {opts.generations.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </label>
      <div className="flex items-end gap-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-neutral-700">{t('yearFrom')}</span>
          <Input
            type="number"
            inputMode="numeric"
            value={entry.yearFrom ?? ''}
            onChange={(e) =>
              onChange({ ...entry, yearFrom: e.target.value ? Number(e.target.value) : undefined })
            }
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-neutral-700">{t('yearTo')}</span>
          <Input
            type="number"
            inputMode="numeric"
            value={entry.yearTo ?? ''}
            onChange={(e) =>
              onChange({ ...entry, yearTo: e.target.value ? Number(e.target.value) : undefined })
            }
          />
        </label>
        <Button
          type="button"
          variant="ghost"
          size="md"
          onClick={onRemove}
          aria-label={t('remove')}
          className="self-end"
        >
          <Trash2 className="h-4 w-4" aria-hidden />
        </Button>
      </div>
    </div>
  );
}
