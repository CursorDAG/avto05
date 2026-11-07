'use client';

import type { BrandDto, CategoryDto, RegionDto } from '@avto05/types';
import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';

import type { SearchFilters } from '../_lib/filters';

import { formatVolume } from '@/lib/format-engine';

interface ActiveFiltersBadgesProps {
  filters: SearchFilters;
  regions: RegionDto[];
  brands: BrandDto[];
  categories: CategoryDto[];
  onChange: (next: SearchFilters) => void;
  onReset: () => void;
}

function formatNumber(n: number): string {
  return new Intl.NumberFormat('ru-RU').format(n);
}

export function ActiveFiltersBadges({
  filters,
  regions,
  brands,
  categories,
  onChange,
  onReset,
}: ActiveFiltersBadgesProps) {
  const t = useTranslations('search.badges');
  const tEnum = useTranslations('search.enum');

  const clear = (patch: Partial<SearchFilters>): void => {
    onChange({ ...filters, ...patch });
  };

  const chips: Array<{ key: string; label: string; onClear: () => void }> = [];

  if (filters.q) {
    chips.push({
      key: 'q',
      label: `«${filters.q}»`,
      onClear: () => clear({ q: undefined }),
    });
  }
  if (filters.categoryId) {
    const c = categories.find((x) => x.id === filters.categoryId);
    chips.push({
      key: 'cat',
      label: c?.name ?? t('category'),
      onClear: () => clear({ categoryId: undefined }),
    });
  }
  if (filters.brandId) {
    const b = brands.find((x) => x.id === filters.brandId);
    chips.push({
      key: 'brand',
      label: b?.name ?? t('brand'),
      onClear: () => clear({ brandId: undefined, modelId: undefined }),
    });
  }
  if (filters.regionId) {
    const r = regions.find((x) => x.id === filters.regionId);
    chips.push({
      key: 'region',
      label: r?.name ?? t('region'),
      onClear: () => clear({ regionId: undefined, cityId: undefined }),
    });
  }
  if (filters.yearFrom !== undefined || filters.yearTo !== undefined) {
    const a = filters.yearFrom ?? '';
    const b = filters.yearTo ?? '';
    chips.push({
      key: 'year',
      label: `${t('year')}: ${a || '…'}–${b || '…'}`,
      onClear: () => clear({ yearFrom: undefined, yearTo: undefined }),
    });
  }
  if (filters.priceFrom !== undefined || filters.priceTo !== undefined) {
    const a = filters.priceFrom !== undefined ? formatNumber(filters.priceFrom) : '';
    const b = filters.priceTo !== undefined ? formatNumber(filters.priceTo) : '';
    chips.push({
      key: 'price',
      label: `${t('price')}: ${a || '…'}–${b || '…'} ₽`,
      onClear: () => clear({ priceFrom: undefined, priceTo: undefined }),
    });
  }
  if (filters.mileageFrom !== undefined || filters.mileageTo !== undefined) {
    const a = filters.mileageFrom !== undefined ? formatNumber(filters.mileageFrom) : '';
    const b = filters.mileageTo !== undefined ? formatNumber(filters.mileageTo) : '';
    chips.push({
      key: 'mileage',
      label: `${t('mileage')}: ${a || '…'}–${b || '…'} км`,
      onClear: () => clear({ mileageFrom: undefined, mileageTo: undefined }),
    });
  }
  if (filters.engineVolumeFrom !== undefined || filters.engineVolumeTo !== undefined) {
    const a =
      filters.engineVolumeFrom !== undefined ? formatVolume(filters.engineVolumeFrom) : '';
    const b = filters.engineVolumeTo !== undefined ? formatVolume(filters.engineVolumeTo) : '';
    chips.push({
      key: 'engine-volume',
      label: `${t('engineVolume')}: ${a || '…'}–${b || '…'} л`,
      onClear: () => clear({ engineVolumeFrom: undefined, engineVolumeTo: undefined }),
    });
  }
  if (filters.enginePowerFrom !== undefined || filters.enginePowerTo !== undefined) {
    const a = filters.enginePowerFrom !== undefined ? formatNumber(filters.enginePowerFrom) : '';
    const b = filters.enginePowerTo !== undefined ? formatNumber(filters.enginePowerTo) : '';
    chips.push({
      key: 'engine-power',
      label: `${t('enginePower')}: ${a || '…'}–${b || '…'} л.с.`,
      onClear: () => clear({ enginePowerFrom: undefined, enginePowerTo: undefined }),
    });
  }
  for (const v of filters.bodyType ?? []) {
    chips.push({
      key: `body-${v}`,
      label: tEnum(`body.${v}`),
      onClear: () => clear({ bodyType: filters.bodyType?.filter((x) => x !== v) ?? undefined }),
    });
  }
  for (const v of filters.fuelType ?? []) {
    chips.push({
      key: `fuel-${v}`,
      label: tEnum(`fuel.${v}`),
      onClear: () => clear({ fuelType: filters.fuelType?.filter((x) => x !== v) ?? undefined }),
    });
  }
  for (const v of filters.transmission ?? []) {
    chips.push({
      key: `tr-${v}`,
      label: tEnum(`transmission.${v}`),
      onClear: () =>
        clear({ transmission: filters.transmission?.filter((x) => x !== v) ?? undefined }),
    });
  }
  for (const v of filters.drive ?? []) {
    chips.push({
      key: `drv-${v}`,
      label: tEnum(`drive.${v}`),
      onClear: () => clear({ drive: filters.drive?.filter((x) => x !== v) ?? undefined }),
    });
  }
  for (const v of filters.condition ?? []) {
    chips.push({
      key: `c-${v}`,
      label: tEnum(`condition.${v}`),
      onClear: () => clear({ condition: filters.condition?.filter((x) => x !== v) ?? undefined }),
    });
  }
  if (filters.onlyWithPhoto) {
    chips.push({
      key: 'photo',
      label: t('onlyWithPhoto'),
      onClear: () => clear({ onlyWithPhoto: undefined }),
    });
  }
  if (filters.isNegotiable) {
    chips.push({
      key: 'neg',
      label: t('isNegotiable'),
      onClear: () => clear({ isNegotiable: undefined }),
    });
  }
  if (filters.customsCleared !== undefined) {
    chips.push({
      key: 'cust',
      label: filters.customsCleared ? t('customsCleared') : t('notCustomsCleared'),
      onClear: () => clear({ customsCleared: undefined }),
    });
  }
  if (filters.vehicleAccounting?.length) {
    chips.push({
      key: 'vehicle-accounting',
      label: `Учет: ${filters.vehicleAccounting.join(', ')}`,
      onClear: () => clear({ vehicleAccounting: undefined }),
    });
  }

  if (chips.length === 0) return null;

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          onClick={chip.onClear}
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-sm text-neutral-700 shadow-xs ring-1 ring-neutral-200 transition-colors hover:bg-neutral-50"
        >
          <span>{chip.label}</span>
          <X className="h-4 w-4 text-neutral-400" aria-hidden />
        </button>
      ))}
      <button
        type="button"
        onClick={onReset}
        className="text-sm font-medium text-brand-red-600 hover:text-brand-red-700"
      >
        {t('resetAll')}
      </button>
    </div>
  );
}
