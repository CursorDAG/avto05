'use client';

import type { BrandDto, CategoryDto, CityDto, ModelDto, RegionDto } from '@avto05/types';
import type { BodyType } from '@avto05/types';
import { Button, cn } from '@avto05/ui';
import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';

import {
  BODY_TYPES,
  CONDITIONS,
  DRIVES,
  FUEL_TYPES,
  TRANSMISSIONS,
  VEHICLE_ACCOUNTINGS,
  type SearchFilters,
} from '../_lib/filters';

import { BodyTypeIcon } from '@/components/icons/BodyTypeIcon';
import { CityCombobox } from '@/components/listing/CityCombobox';
import { catalogApi } from '@/lib/api/catalog';


interface SearchFiltersProps {
  filters: SearchFilters;
  region: string | undefined;
  onRegionChange: (id: string | undefined) => void;
  regions: RegionDto[];
  brands: BrandDto[];
  categories: CategoryDto[];
  onChange: (next: SearchFilters) => void;
  onReset: () => void;
}

const inputClass = cn(
  'flex h-10 w-full rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-900',
  'transition-colors duration-micro tabular-nums',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
);

const selectClass = cn(inputClass, 'appearance-none pr-8');

const PRICE_CHIPS = [100_000, 500_000, 1_000_000, 3_000_000];

interface SectionProps {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}

function Section({ title, children, defaultOpen = true }: SectionProps) {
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

export function SearchFilters({
  filters,
  regions,
  brands,
  categories,
  onChange,
  onReset,
}: SearchFiltersProps) {
  const t = useTranslations('search.filters');
  const tEnum = useTranslations('search.enum');

  const [models, setModels] = useState<ModelDto[]>([]);

  useEffect(() => {
    if (!filters.brandId) {
      setModels([]);
      return;
    }
    let cancelled = false;
    catalogApi
      .models(filters.brandId)
      .then((res) => {
        if (!cancelled) setModels(res.items);
      })
      .catch(() => {
        if (!cancelled) setModels([]);
      });
    return () => {
      cancelled = true;
    };
  }, [filters.brandId]);

  const patch = (p: Partial<SearchFilters>): void => {
    onChange({ ...filters, ...p });
  };

  const toggleEnum = <T extends string>(
    key: keyof SearchFilters,
    value: T,
  ): void => {
    const current = (filters[key] as T[] | undefined) ?? [];
    const next = current.includes(value)
      ? current.filter((v) => v !== value)
      : [...current, value];
    onChange({ ...filters, [key]: next.length > 0 ? next : undefined });
  };

  const categoryValue = useMemo(() => {
    if (!filters.categoryId) return 'any';
    const c = categories.find((x) => x.id === filters.categoryId);
    return c?.slug ?? 'any';
  }, [filters.categoryId, categories]);

  const setCategory = (slug: string): void => {
    if (slug === 'any') {
      patch({ categoryId: undefined });
      return;
    }
    const c = categories.find((x) => x.slug === slug);
    patch({ categoryId: c?.id });
  };

  return (
    <div className="rounded-lg border border-neutral-200 bg-white px-4 shadow-xs">
      <Section title={t('section.category')}>
        <div className="flex flex-col gap-2">
          <RadioRow
            name="category"
            value="any"
            checked={categoryValue === 'any'}
            onChange={() => setCategory('any')}
            label={t('category.any')}
          />
          <RadioRow
            name="category"
            value="cars-new"
            checked={categoryValue === 'cars-new'}
            onChange={() => setCategory('cars-new')}
            label={t('category.new')}
          />
          <RadioRow
            name="category"
            value="cars-used"
            checked={categoryValue === 'cars-used'}
            onChange={() => setCategory('cars-used')}
            label={t('category.used')}
          />
        </div>
      </Section>

      <Section title={t('section.location')}>
        <div className="flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-xs text-neutral-600">
            <span>{t('location.region')}</span>
            <select
              className={selectClass}
              value={filters.regionId ?? ''}
              onChange={(e) => patch({ regionId: e.target.value || undefined, cityId: undefined })}
            >
              <option value="">{t('location.anyRegion')}</option>
              {regions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-neutral-600">
            <span>{t('location.city')}</span>
            <CityCombobox
              regionId={filters.regionId}
              value={filters.cityId}
              placeholder={t('location.cityPlaceholder')}
              onChange={(cityId: string, city: CityDto | null) => {
                patch({ cityId: cityId || undefined, regionId: city?.regionId ?? filters.regionId });
              }}
            />
          </label>
        </div>
      </Section>

      <Section title={t('section.brandModel')}>
        <div className="flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-xs text-neutral-600">
            <span>{t('brand.label')}</span>
            <select
              className={selectClass}
              value={filters.brandId ?? ''}
              onChange={(e) =>
                patch({ brandId: e.target.value || undefined, modelId: undefined })
              }
            >
              <option value="">{t('brand.any')}</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-neutral-600">
            <span>{t('model.label')}</span>
            <select
              className={selectClass}
              value={filters.modelId ?? ''}
              onChange={(e) => patch({ modelId: e.target.value || undefined })}
              disabled={!filters.brandId}
            >
              <option value="">
                {filters.brandId ? t('model.any') : t('model.selectBrandFirst')}
              </option>
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </Section>

      <Section title={t('section.price')}>
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              inputMode="numeric"
              min={0}
              placeholder={t('price.from')}
              className={inputClass}
              value={filters.priceFrom ?? ''}
              onChange={(e) =>
                patch({ priceFrom: e.target.value ? Number(e.target.value) : undefined })
              }
            />
            <input
              type="number"
              inputMode="numeric"
              min={0}
              placeholder={t('price.to')}
              className={inputClass}
              value={filters.priceTo ?? ''}
              onChange={(e) =>
                patch({ priceTo: e.target.value ? Number(e.target.value) : undefined })
              }
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PRICE_CHIPS.map((amount) => (
              <button
                key={amount}
                type="button"
                onClick={() => patch({ priceTo: amount })}
                className={cn(
                  'rounded-full bg-neutral-100 px-3 py-1 text-xs text-neutral-700 hover:bg-neutral-200',
                  filters.priceTo === amount && 'bg-brand-red-500 text-white hover:bg-brand-red-600',
                )}
              >
                {t('price.upTo', { amount: new Intl.NumberFormat('ru-RU').format(amount) })}
              </button>
            ))}
          </div>
        </div>
      </Section>

      <Section title={t('section.year')}>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            inputMode="numeric"
            min={1900}
            max={2100}
            placeholder={t('year.from')}
            className={inputClass}
            value={filters.yearFrom ?? ''}
            onChange={(e) =>
              patch({ yearFrom: e.target.value ? Number(e.target.value) : undefined })
            }
          />
          <input
            type="number"
            inputMode="numeric"
            min={1900}
            max={2100}
            placeholder={t('year.to')}
            className={inputClass}
            value={filters.yearTo ?? ''}
            onChange={(e) =>
              patch({ yearTo: e.target.value ? Number(e.target.value) : undefined })
            }
          />
        </div>
      </Section>

      <Section title={t('section.mileage')}>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            inputMode="numeric"
            min={0}
            placeholder={t('mileage.from')}
            className={inputClass}
            value={filters.mileageFrom ?? ''}
            onChange={(e) =>
              patch({ mileageFrom: e.target.value ? Number(e.target.value) : undefined })
            }
          />
          <input
            type="number"
            inputMode="numeric"
            min={0}
            placeholder={t('mileage.to')}
            className={inputClass}
            value={filters.mileageTo ?? ''}
            onChange={(e) =>
              patch({ mileageTo: e.target.value ? Number(e.target.value) : undefined })
            }
          />
        </div>
      </Section>

      <Section title={t('section.body')} defaultOpen={false}>
        <BodyTypeCheckboxGrid
          values={BODY_TYPES}
          selected={filters.bodyType ?? []}
          onToggle={(v) => toggleEnum('bodyType', v)}
          label={(v) => tEnum(`body.${v}`)}
        />
      </Section>

      <Section title={t('section.transmission')} defaultOpen={false}>
        <CheckboxGroup
          values={TRANSMISSIONS}
          selected={filters.transmission ?? []}
          onToggle={(v) => toggleEnum('transmission', v)}
          label={(v) => tEnum(`transmission.${v}`)}
        />
      </Section>

      <Section title={t('section.fuel')} defaultOpen={false}>
        <CheckboxGroup
          values={FUEL_TYPES}
          selected={filters.fuelType ?? []}
          onToggle={(v) => toggleEnum('fuelType', v)}
          label={(v) => tEnum(`fuel.${v}`)}
        />
      </Section>

      <Section title={t('section.drive')} defaultOpen={false}>
        <CheckboxGroup
          values={DRIVES}
          selected={filters.drive ?? []}
          onToggle={(v) => toggleEnum('drive', v)}
          label={(v) => tEnum(`drive.${v}`)}
        />
      </Section>

      <Section title={t('section.condition')} defaultOpen={false}>
        <CheckboxGroup
          values={CONDITIONS}
          selected={filters.condition ?? []}
          onToggle={(v) => toggleEnum('condition', v)}
          label={(v) => tEnum(`condition.${v}`)}
        />
      </Section>

      <Section title={t('section.flags')} defaultOpen={false}>
        <div className="flex flex-col gap-2">
          <BooleanRow
            label={t('flags.onlyWithPhoto')}
            checked={filters.onlyWithPhoto === true}
            onChange={(v) => patch({ onlyWithPhoto: v || undefined })}
          />
          <BooleanRow
            label={t('flags.negotiable')}
            checked={filters.isNegotiable === true}
            onChange={(v) => patch({ isNegotiable: v || undefined })}
          />
          <BooleanRow
            label={t('flags.customsCleared')}
            checked={filters.customsCleared === true}
            onChange={(v) => patch({ customsCleared: v ? true : undefined })}
          />
          <div className="mt-2 flex flex-col gap-1">
            <span className="text-sm font-medium text-neutral-700">Учет автомобиля</span>
            {VEHICLE_ACCOUNTINGS.map((accounting) => (
              <label key={accounting} className="flex items-center gap-2 text-sm text-neutral-600">
                <input
                  type="checkbox"
                  checked={filters.vehicleAccounting?.includes(accounting) ?? false}
                  onChange={(event) => {
                    const current = filters.vehicleAccounting ?? [];
                    const next = event.target.checked
                      ? accounting === 'RU'
                        ? ['RU']
                        : [...current.filter((value) => value !== 'RU'), accounting]
                      : current.filter((value) => value !== accounting);
                    onChange({ ...filters, vehicleAccounting: next.length ? next : undefined });
                  }}
                />
                {accounting === 'RU'
                  ? 'РФ'
                  : accounting === 'KG_GTD'
                    ? 'KG: ГТД'
                    : accounting === 'KG_TPO'
                      ? 'KG: ТПО (переоформление через год)'
                      : 'KG: квота (только электромобили)'}
              </label>
            ))}
          </div>
          <BooleanRow
            label={'\u041a\u044b\u0440\u0433\u044b\u0437\u0441\u043a\u0438\u0439 \u0443\u0447\u0435\u0442 / \u043d\u0435 \u0440\u0430\u0441\u0442\u0430\u043c\u043e\u0436\u0435\u043d'}
            checked={filters.customsCleared === false}
            onChange={(v) => patch({ customsCleared: v ? false : undefined })}
          />
        </div>
      </Section>

      <div className="flex border-t border-neutral-100 py-3">
        <Button
          type="button"
          variant="ghost"
          size="md"
          className="w-full"
          onClick={onReset}
        >
          {t('reset')}
        </Button>
      </div>
    </div>
  );
}

interface RadioRowProps {
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  label: string;
}

function RadioRow({ name, value, checked, onChange, label }: RadioRowProps) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-neutral-800">
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
        className="h-4 w-4 text-brand-red-500 focus:ring-brand-red-500"
      />
      {label}
    </label>
  );
}

interface BooleanRowProps {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}

function BooleanRow({ label, checked, onChange }: BooleanRowProps) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-neutral-800">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded text-brand-red-500 focus:ring-brand-red-500"
      />
      {label}
    </label>
  );
}

interface CheckboxGroupProps<T extends string> {
  values: readonly T[];
  selected: readonly string[];
  onToggle: (v: T) => void;
  label: (v: T) => string;
}

function CheckboxGroup<T extends string>({
  values,
  selected,
  onToggle,
  label,
}: CheckboxGroupProps<T>) {
  return (
    <div className="grid grid-cols-1 gap-1.5">
      {values.map((v) => (
        <label
          key={v}
          className="flex cursor-pointer items-center gap-2 text-sm text-neutral-800"
        >
          <input
            type="checkbox"
            checked={selected.includes(v)}
            onChange={() => onToggle(v)}
            className="h-4 w-4 rounded text-brand-red-500 focus:ring-brand-red-500"
          />
          {label(v)}
        </label>
      ))}
    </div>
  );
}

interface BodyTypeCheckboxGridProps {
  values: readonly string[];
  selected: readonly string[];
  onToggle: (v: string) => void;
  label: (v: string) => string;
}

function BodyTypeCheckboxGrid({
  values,
  selected,
  onToggle,
  label,
}: BodyTypeCheckboxGridProps) {
  return (
    <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-2 md:grid-cols-3">
      {values.map((v) => {
        const checked = selected.includes(v);
        return (
          <button
            key={v}
            type="button"
            onClick={() => onToggle(v)}
            aria-pressed={checked}
            className={cn(
              'flex flex-col items-center justify-center gap-1 rounded-md border px-2 py-2 text-xs',
              'transition-colors duration-micro focus-visible:outline-none focus-visible:ring-2',
              'focus-visible:ring-focus focus-visible:ring-offset-1',
              checked
                ? 'border-brand-red-500 bg-brand-red-50 text-brand-red-700'
                : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300 hover:bg-neutral-50',
            )}
          >
            <BodyTypeIcon
              type={v as BodyType}
              size={28}
              className={cn(checked ? 'text-brand-red-600' : 'text-neutral-500')}
              aria-label={label(v)}
            />
            <span className="text-center leading-tight">{label(v)}</span>
          </button>
        );
      })}
    </div>
  );
}
