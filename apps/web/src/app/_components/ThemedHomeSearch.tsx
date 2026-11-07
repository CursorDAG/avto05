'use client';

import type { BrandDto, ModelDto, RegionDto } from '@avto05/types';
import { Button, cn } from '@avto05/ui';
import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { useTheme } from '@/contexts/ThemeContext';
import { catalogApi } from '@/lib/api/catalog';

interface ThemedHomeSearchProps {
  regions: RegionDto[];
  brands: BrandDto[];
  defaultRegionIso?: string;
  embedded?: boolean;
}

export function ThemedHomeSearch({
  regions,
  brands,
  defaultRegionIso = 'RU-DA',
  embedded = false,
}: ThemedHomeSearchProps) {
  const t = useTranslations('home.hero');
  const router = useRouter();
  const { theme } = useTheme();
  const isMountains = theme === 'mountains';

  const initialRegion = regions.find((r) => r.iso === defaultRegionIso) ?? regions[0];
  const [regionId, setRegionId] = useState<string>(initialRegion?.id ?? '');
  const [brandId, setBrandId] = useState<string>('');
  const [modelId, setModelId] = useState<string>('');
  const [models, setModels] = useState<ModelDto[]>([]);

  useEffect(() => {
    if (!brandId) {
      setModels([]);
      setModelId('');
      return;
    }
    let cancelled = false;
    catalogApi
      .models(brandId)
      .then((res) => {
        if (!cancelled) setModels(res.items);
      })
      .catch(() => {
        if (!cancelled) setModels([]);
      });
    setModelId('');
    return () => {
      cancelled = true;
    };
  }, [brandId]);

  function onSubmit(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    const params = new URLSearchParams();
    if (regionId) params.set('regionId', regionId);
    if (brandId) params.set('brandId', brandId);
    if (modelId) params.set('modelId', modelId);
    const qs = params.toString();
    router.push(qs ? `/search?${qs}` : '/search');
  }

  const selectClass = cn(
    'h-12 w-full min-w-0 appearance-none rounded-md border bg-white px-3 text-base transition-colors duration-micro',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
    'disabled:cursor-not-allowed disabled:bg-neutral-50 disabled:text-neutral-400',
    isMountains
      ? 'border-theme-blue-200 text-theme-blue-900 focus-visible:border-theme-blue-400 focus-visible:ring-theme-blue-300'
      : 'border-neutral-200 text-neutral-900 focus-visible:ring-focus'
  );

  if (isMountains) {
    return (
      <form
        onSubmit={onSubmit}
        className={cn(
          'grid w-full grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_auto]',
          embedded ? 'p-0' : 'rounded-xl border-2 border-theme-blue-300 bg-gradient-to-br from-white via-theme-blue-50/30 to-theme-green-50/20 p-6 shadow-lg sm:p-8',
        )}
        aria-label={t('searchCta')}
      >
        <label className="flex flex-col gap-2 text-sm">
          <span className="font-bold text-theme-blue-800">{t('regionLabel')}</span>
          <select
            className={selectClass}
            value={regionId}
            onChange={(e) => setRegionId(e.target.value)}
          >
            <option value="">{t('selectRegion')}</option>
            {regions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-2 text-sm">
          <span className="font-bold text-theme-blue-800">{t('brandLabel')}</span>
          <select
            className={selectClass}
            value={brandId}
            onChange={(e) => setBrandId(e.target.value)}
          >
            <option value="">{t('anyBrand')}</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-2 text-sm">
          <span className="font-bold text-theme-blue-800">{t('modelLabel')}</span>
          <select
            className={selectClass}
            value={modelId}
            onChange={(e) => setModelId(e.target.value)}
            disabled={!brandId}
          >
            <option value="">{brandId ? t('anyModel') : t('selectBrandFirst')}</option>
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-end">
          <Button
            type="submit"
            className={cn(
              'h-12 w-full gap-2 rounded-xl bg-theme-blue-600 font-bold text-white shadow-lg transition-all hover:bg-theme-blue-700 hover:shadow-lg lg:w-auto lg:px-10',
            )}
          >
            <Search className="h-5 w-5" aria-hidden />
            {t('searchCta')}
          </Button>
        </div>
      </form>
    );
  }

  // Дефолтный дизайн
  return (
    <form
      onSubmit={onSubmit}
      className={cn(
        'grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_auto]',
        embedded
          ? 'p-0'
          : 'hero-search-card rounded-lg border border-white/70 bg-white/90 p-5 shadow-lg backdrop-blur-sm sm:p-6',
      )}
      aria-label={t('searchCta')}
    >
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-neutral-700">{t('regionLabel')}</span>
        <select
          className={selectClass}
          value={regionId}
          onChange={(e) => setRegionId(e.target.value)}
        >
          <option value="">{t('selectRegion')}</option>
          {regions.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-neutral-700">{t('brandLabel')}</span>
        <select
          className={selectClass}
          value={brandId}
          onChange={(e) => setBrandId(e.target.value)}
        >
          <option value="">{t('anyBrand')}</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-neutral-700">{t('modelLabel')}</span>
        <select
          className={selectClass}
          value={modelId}
          onChange={(e) => setModelId(e.target.value)}
          disabled={!brandId}
        >
          <option value="">{brandId ? t('anyModel') : t('selectBrandFirst')}</option>
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </label>

      <div className="flex items-end">
        <Button type="submit" variant="primary" size="lg" className="h-12 w-full gap-2 lg:w-auto lg:px-8">
          <Search className="h-4 w-4" aria-hidden />
          {t('searchCta')}
        </Button>
      </div>
    </form>
  );
}
