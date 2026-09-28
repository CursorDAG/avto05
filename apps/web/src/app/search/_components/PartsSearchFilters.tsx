'use client';

// [track-W13] Парный набор фильтров запчастей для /search?kind=PART|WHEEL.
import type { BrandDto, CategoryNodeDto, ModelDto } from '@avto05/types';
import { Input, cn } from '@avto05/ui';
import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { PART_CONDITIONS, PART_ORIGINALITIES, type SearchFilters } from '../_lib/filters';

import { catalogApi } from '@/lib/api/catalog';
import { partsApi, extractPartsRoot } from '@/lib/api/parts';

const inputClass = cn(
  'flex h-10 w-full rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-900',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
);
const selectClass = cn(inputClass, 'appearance-none pr-8');

export interface PartsSearchFiltersProps {
  filters: SearchFilters;
  brands: BrandDto[];
  onChange: (next: SearchFilters) => void;
}

function Section({
  title,
  children,
  defaultOpen = true,
}: {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-t border-neutral-100 first:border-t-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between py-3 text-left text-sm font-semibold text-neutral-900"
      >
        <span>{title}</span>
        <ChevronDown
          className={cn('h-4 w-4 text-neutral-500 transition-transform', open && 'rotate-180')}
          aria-hidden
        />
      </button>
      {open ? <div className="pb-4">{children}</div> : null}
    </section>
  );
}

export function PartsSearchFilters({ filters, brands, onChange }: PartsSearchFiltersProps) {
  const t = useTranslations('parts.search.filters');
  const tCond = useTranslations('parts.form.condition');
  const tOrig = useTranslations('parts.form.originality');

  const [partsRoot, setPartsRoot] = useState<CategoryNodeDto | null>(null);
  const [models, setModels] = useState<ModelDto[]>([]);

  useEffect(() => {
    let cancelled = false;
    partsApi
      .categoryTree()
      .then((tree) => {
        if (!cancelled) setPartsRoot(extractPartsRoot(tree.items));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!filters.compatibleBrandId) {
      setModels([]);
      return;
    }
    let cancelled = false;
    catalogApi
      .models(filters.compatibleBrandId)
      .then((res) => {
        if (!cancelled) setModels(res.items);
      })
      .catch(() => {
        if (!cancelled) setModels([]);
      });
    return () => {
      cancelled = true;
    };
  }, [filters.compatibleBrandId]);

  const patch = (p: Partial<SearchFilters>): void => {
    onChange({ ...filters, ...p });
  };

  const toggleEnum = (key: 'partCondition' | 'partOriginality', value: string): void => {
    const current = filters[key] ?? [];
    const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
    patch({ [key]: next.length ? next : undefined });
  };

  return (
    <div className="rounded-lg border border-neutral-200 bg-white px-4 shadow-xs">
      <Section title={t('category')}>
        <select
          className={selectClass}
          value={filters.partCategorySlug ?? ''}
          onChange={(e) => patch({ partCategorySlug: e.target.value || undefined })}
          data-testid="parts-filter-category"
        >
          <option value="">{t('categoryAll')}</option>
          {partsRoot?.children.flatMap((parent) => [
            <option key={parent.slug} value={parent.slug} className="font-semibold">
              {parent.name}
            </option>,
            ...parent.children.map((child) => (
              <option key={child.slug} value={child.slug}>
                {`  ${child.name}`}
              </option>
            )),
          ])}
        </select>
      </Section>

      <Section title={t('compatibility')}>
        <div className="flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-xs text-neutral-600">
            <span>{t('selectBrand')}</span>
            <select
              className={selectClass}
              value={filters.compatibleBrandId ?? ''}
              onChange={(e) =>
                patch({
                  compatibleBrandId: e.target.value || undefined,
                  compatibleModelId: undefined,
                })
              }
              data-testid="parts-filter-brand"
            >
              <option value="">—</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-neutral-600">
            <span>{t('selectModel')}</span>
            <select
              className={selectClass}
              value={filters.compatibleModelId ?? ''}
              disabled={!filters.compatibleBrandId}
              onChange={(e) => patch({ compatibleModelId: e.target.value || undefined })}
            >
              <option value="">—</option>
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </Section>

      <Section title={t('condition')}>
        <div className="flex flex-col gap-1.5">
          {PART_CONDITIONS.map((v) => (
            <label key={v} className="flex items-center gap-2 text-sm text-neutral-800">
              <input
                type="checkbox"
                checked={filters.partCondition?.includes(v) ?? false}
                onChange={() => toggleEnum('partCondition', v)}
                className="h-4 w-4 rounded-sm text-brand-red-500 focus:ring-brand-red-500"
                data-testid={`parts-filter-condition-${v}`}
              />
              {tCond(v)}
            </label>
          ))}
        </div>
      </Section>

      <Section title={t('originality')} defaultOpen={false}>
        <div className="flex flex-col gap-1.5">
          {PART_ORIGINALITIES.map((v) => (
            <label key={v} className="flex items-center gap-2 text-sm text-neutral-800">
              <input
                type="checkbox"
                checked={filters.partOriginality?.includes(v) ?? false}
                onChange={() => toggleEnum('partOriginality', v)}
                className="h-4 w-4 rounded-sm text-brand-red-500 focus:ring-brand-red-500"
              />
              {tOrig(v)}
            </label>
          ))}
        </div>
      </Section>

      <Section title={t('partNumber')} defaultOpen={false}>
        <Input
          placeholder={t('partNumberPlaceholder')}
          value={filters.partNumber ?? ''}
          onChange={(e) => patch({ partNumber: e.target.value || undefined })}
          data-testid="parts-filter-partnumber"
        />
      </Section>

      <Section title={t('partBrand')} defaultOpen={false}>
        <Input
          placeholder={t('partBrandPlaceholder')}
          value={filters.partBrand ?? ''}
          onChange={(e) => patch({ partBrand: e.target.value || undefined })}
        />
      </Section>
    </div>
  );
}

export function KindToggle({
  value,
  onChange,
}: {
  value: SearchFilters['kind'];
  onChange: (kind: SearchFilters['kind']) => void;
}) {
  const t = useTranslations('parts.search.kind');
  const current = value === 'PART' || value === 'WHEEL' ? 'PART' : 'VEHICLE';
  return (
    <div
      role="radiogroup"
      className="inline-flex rounded-md border border-neutral-200 bg-white p-0.5"
      data-testid="search-kind-toggle"
    >
      <button
        type="button"
        role="radio"
        aria-checked={current === 'VEHICLE'}
        onClick={() => onChange(undefined)}
        className={cn(
          'rounded-sm px-3 py-1.5 text-sm transition-colors',
          current === 'VEHICLE'
            ? 'bg-brand-red-500 text-white'
            : 'text-neutral-700 hover:bg-neutral-100',
        )}
      >
        {t('vehicle')}
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={current === 'PART'}
        onClick={() => onChange('PART')}
        className={cn(
          'rounded-sm px-3 py-1.5 text-sm transition-colors',
          current === 'PART'
            ? 'bg-brand-red-500 text-white'
            : 'text-neutral-700 hover:bg-neutral-100',
        )}
      >
        {t('part')}
      </button>
    </div>
  );
}
