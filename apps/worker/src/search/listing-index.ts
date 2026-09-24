// [track-D-phase3] Контракт документа в Meilisearch и настройки индекса.
// Источник правды и для миграции (scripts/setup-meili-index.ts), и для
// reindex-процессора (processors/search-reindex.processor.ts).

export const LISTING_INDEX_PRIMARY_KEY = 'id';

export const LISTING_INDEX_SETTINGS = {
  searchableAttributes: ['title', 'description', 'brand.name', 'model.name'],
  filterableAttributes: [
    'status',
    'brandId',
    'modelId',
    'year',
    'priceAmount',
    'regionId',
    'cityId',
    'bodyType',
    'fuelType',
    'transmission',
    'driveType',
    'promotionType',
    'vehicleAccounting',
    // [track-W12] Parts API facets.
    'kind',
    'partCategorySlug',
    'partCondition',
    'partOriginality',
    'partBrand',
    'partNumber',
    'compatibleBrandIds',
    'compatibleModelIds',
  ],
  sortableAttributes: ['createdAt', 'priceAmount', 'promotionRank'],
  rankingRules: [
    'promotionRank:desc',
    'words',
    'typo',
    'proximity',
    'attribute',
    'sort',
    'exactness',
  ],
} as const;

export type PromotionTypeValue = 'BOOST' | 'HIGHLIGHT' | 'TOP' | 'PREMIUM' | null;

const PROMOTION_RANK_MAP: Record<NonNullable<PromotionTypeValue>, number> = {
  BOOST: 1,
  HIGHLIGHT: 2,
  TOP: 3,
  PREMIUM: 4,
};

// Если promotedUntil в прошлом — промо считается истёкшим, rank=0. Документ
// остаётся в индексе с promotionType=null. timedecay (затухание со временем
// внутри активного окна) — TODO Phase 3.5.
export function computePromotionRank(
  promotionType: PromotionTypeValue,
  promotedUntil: Date | null,
  now: Date = new Date(),
): number {
  if (!promotionType) return 0;
  if (promotedUntil && promotedUntil.getTime() <= now.getTime()) return 0;
  return PROMOTION_RANK_MAP[promotionType];
}
