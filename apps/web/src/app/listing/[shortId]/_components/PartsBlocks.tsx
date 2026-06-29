// [track-W13] Блок «характеристики запчасти» на детальной карточке.
import type { ListingDto } from '@avto05/types';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { PartConditionBadge } from '@/components/parts/PartConditionBadge';
import { PartNumberChip } from '@/components/parts/PartNumberChip';

interface CompatItem {
  brandId: string;
  brandName?: string;
  modelId?: string | null;
  modelName?: string;
  generationId?: string | null;
  generationName?: string;
  yearFrom?: number | null;
  yearTo?: number | null;
}

export interface PartsBlocksProps {
  listing: ListingDto & {
    kind?: string;
    partCondition?: string | null;
    partOriginality?: string | null;
    partNumber?: string | null;
    partBrand?: string | null;
    partCategorySlug?: string | null;
    compatibleVehicles?: CompatItem[];
  };
}

const WHEEL_FIELDS: Array<{ key: string; labelKey: string }> = [
  { key: 'diameter', labelKey: 'wheel.diameter' },
  { key: 'width', labelKey: 'wheel.width' },
  { key: 'profile', labelKey: 'wheel.profile' },
  { key: 'loadIndex', labelKey: 'wheel.loadIndex' },
  { key: 'speedIndex', labelKey: 'wheel.speedIndex' },
  { key: 'season', labelKey: 'wheel.season' },
  { key: 'pcd', labelKey: 'wheel.pcd' },
  { key: 'offset', labelKey: 'wheel.offset' },
];

export async function PartsBlocks({ listing }: PartsBlocksProps) {
  if (listing.kind !== 'PART' && listing.kind !== 'WHEEL') return null;

  const t = await getTranslations('parts.detail');
  const tCond = await getTranslations('parts.form.condition');
  const tOrig = await getTranslations('parts.form.originality');
  const tWheel = await getTranslations('parts.form');

  const attrs = (listing.attributes ?? {}) as Record<string, unknown>;

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-neutral-200 bg-white p-4">
      <div className="flex flex-wrap items-center gap-3">
        {listing.partCondition ? (
          <div className="flex flex-col gap-1">
            <span className="text-xs text-neutral-500">{t('condition')}</span>
            <PartConditionBadge
              condition={listing.partCondition as 'NEW' | 'USED' | 'REFURBISHED' | 'FOR_REPAIR'}
            />
          </div>
        ) : null}
        {listing.partOriginality ? (
          <div className="flex flex-col gap-1">
            <span className="text-xs text-neutral-500">{t('originality')}</span>
            <span className="text-sm font-medium text-neutral-900">
              {tOrig(listing.partOriginality)}
            </span>
          </div>
        ) : null}
        {listing.partBrand ? (
          <div className="flex flex-col gap-1">
            <span className="text-xs text-neutral-500">{t('partBrand')}</span>
            <span className="text-sm font-medium text-neutral-900">{listing.partBrand}</span>
          </div>
        ) : null}
        {listing.partNumber ? (
          <div className="flex flex-col gap-1">
            <span className="text-xs text-neutral-500">{t('partNumber')}</span>
            <PartNumberChip value={listing.partNumber} />
          </div>
        ) : null}
      </div>

      {listing.kind === 'WHEEL' && Object.keys(attrs).length > 0 ? (
        <div>
          <h3 className="mb-2 text-sm font-semibold text-neutral-900">{t('wheelParams')}</h3>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
            {WHEEL_FIELDS.map((f) => {
              const value = attrs[f.key];
              if (value == null || value === '') return null;
              return (
                <div key={f.key} className="flex flex-col">
                  <dt className="text-xs text-neutral-500">{tWheel(f.labelKey)}</dt>
                  <dd className="text-sm font-medium text-neutral-900">{String(value)}</dd>
                </div>
              );
            })}
          </dl>
        </div>
      ) : null}

      <div>
        <h3 className="mb-2 text-sm font-semibold text-neutral-900">{t('compatibility')}</h3>
        {listing.compatibleVehicles && listing.compatibleVehicles.length > 0 ? (
          <ul className="flex flex-wrap gap-2" data-testid="compat-chips">
            {listing.compatibleVehicles.map((c, i) => {
              const params = new URLSearchParams({ kind: 'PART', compatibleBrandId: c.brandId });
              if (c.modelId) params.set('compatibleModelId', c.modelId);
              const label = [c.brandName, c.modelName, c.generationName]
                .filter(Boolean)
                .join(' ');
              const years =
                c.yearFrom || c.yearTo
                  ? ` (${c.yearFrom ?? ''}${c.yearTo && c.yearTo !== c.yearFrom ? `–${c.yearTo}` : ''})`
                  : '';
              return (
                <li key={i}>
                  <Link
                    href={`/search?${params.toString()}`}
                    className="inline-flex items-center rounded-full bg-sky-50 px-3 py-1 text-xs font-medium text-sky-700 ring-1 ring-inset ring-sky-200 transition-colors hover:bg-sky-100"
                  >
                    {label || c.brandId}
                    {years}
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-neutral-500">{t('compatibilityEmpty')}</p>
        )}
      </div>
    </section>
  );
}
