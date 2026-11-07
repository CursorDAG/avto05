'use client';

import type { BrandDto, ModelDto, RegionDto } from '@avto05/types';
import { Search, SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import styles from './HomeV2.module.css';

import { SearchSuggest } from '@/components/search/SearchSuggest';
import { catalogApi } from '@/lib/api/catalog';


interface HomeHeroSearchProps {
  regions: RegionDto[];
  brands: BrandDto[];
  defaultRegionIso?: string;
}

/** Поисковая строка главной — 1:1 по макету (одна панель поверх hero). */
export function HomeHeroSearch({
  regions,
  brands,
  defaultRegionIso = 'RU-DA',
}: HomeHeroSearchProps) {
  const t = useTranslations('home.hero');
  const router = useRouter();
  const initialRegion = regions.find((r) => r.iso === defaultRegionIso) ?? regions[0];
  const [regionId, setRegionId] = useState(initialRegion?.id ?? '');
  const [brandId, setBrandId] = useState('');
  const [modelId, setModelId] = useState('');
  const [models, setModels] = useState<ModelDto[]>([]);
  const [priceFrom, setPriceFrom] = useState('');
  const [priceTo, setPriceTo] = useState('');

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

  function onSubmit(event: React.FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const params = new URLSearchParams();
    if (regionId) params.set('regionId', regionId);
    if (brandId) params.set('brandId', brandId);
    if (modelId) params.set('modelId', modelId);
    if (priceFrom) params.set('priceFrom', priceFrom.replace(/\D/g, ''));
    if (priceTo) params.set('priceTo', priceTo.replace(/\D/g, ''));
    router.push(params.toString() ? `/search?${params.toString()}` : '/search');
  }

  return (
    <div className={styles.searchCard}>
      <div className={styles.smartRow}>
        <SearchSuggest bare placeholder={t('smartPlaceholder')} />
      </div>
      <form onSubmit={onSubmit} role="search" aria-label={t('searchCta')} className={styles.search}>
      <label className={styles.field}>
        <span className={styles.label}>{t('regionLabel')}</span>
        <select
          className={styles.control}
          value={regionId}
          onChange={(e) => setRegionId(e.target.value)}
        >
          <option value="">{t('selectRegion')}</option>
          {regions.map((region) => (
            <option key={region.id} value={region.id}>
              {region.name}
            </option>
          ))}
        </select>
      </label>

      <label className={styles.field}>
        <span className={styles.label}>{t('brandLabel')}</span>
        <select
          className={styles.control}
          value={brandId}
          onChange={(e) => setBrandId(e.target.value)}
        >
          <option value="">{t('anyBrand')}</option>
          {brands.map((brand) => (
            <option key={brand.id} value={brand.id}>
              {brand.name}
            </option>
          ))}
        </select>
      </label>

      <label className={styles.field}>
        <span className={styles.label}>{t('modelLabel')}</span>
        <select
          className={styles.control}
          value={modelId}
          onChange={(e) => setModelId(e.target.value)}
          disabled={!brandId}
        >
          <option value="">{brandId ? t('anyModel') : t('selectBrandFirst')}</option>
          {models.map((model) => (
            <option key={model.id} value={model.id}>
              {model.name}
            </option>
          ))}
        </select>
      </label>

      <div className={styles.field}>
        <span className={styles.label}>{t('priceLabel')}</span>
        <div className="flex items-center gap-1">
          <input
            className={styles.control}
            inputMode="numeric"
            placeholder={t('priceFromPlaceholder')}
            aria-label={t('priceFromPlaceholder')}
            value={priceFrom}
            onChange={(e) => setPriceFrom(e.target.value)}
          />
          <span className="text-neutral-300">—</span>
          <input
            className={styles.control}
            inputMode="numeric"
            placeholder={t('priceToPlaceholder')}
            aria-label={t('priceToPlaceholder')}
            value={priceTo}
            onChange={(e) => setPriceTo(e.target.value)}
          />
        </div>
      </div>

      <button type="submit" className={styles.searchBtn}>
        <Search className="h-4 w-4" aria-hidden />
        {t('searchCta')}
      </button>
      </form>

      <div className={styles.mobileSearchActions}>
        <Link href="/search" className={styles.mobileFiltersLink}>
          <SlidersHorizontal className="h-4 w-4" aria-hidden />
          {t('filters')}
        </Link>
      </div>
    </div>
  );
}
