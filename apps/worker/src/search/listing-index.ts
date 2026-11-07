// [track-D-phase3] Контракт документа в Meilisearch и настройки индекса.
// Источник правды и для миграции (scripts/setup-meili-index.ts), и для
// reindex-процессора (processors/search-reindex.processor.ts).

import { buildSearchSynonyms } from '@avto05/validators';

export const LISTING_INDEX_PRIMARY_KEY = 'id';

export const LISTING_INDEX_SETTINGS = {
  // [smart-search] searchText идёт первым: он содержит и оригинал, и латинскую
  // транслитерацию, поэтому «веста» находит «LADA Vesta», а «camry» — «Toyota Camry».
  searchableAttributes: ['searchText', 'title', 'description', 'brand.name', 'model.name'],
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
    // [contract-change 2026-10-31] Продвижения независимы: фильтр по набору
    // активных типов, а не по единственному promotionType.
    'promotionTypes',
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
  // [smart-search] Числа (года, объёмы) не должны матчиться по опечаткам:
  // иначе запрос «2012» находил бы «2018».
  typoTolerance: {
    disableOnNumbers: true,
  },
  // [smart-search] Разговорные названия («крузак» → «Land Cruiser»).
  // Транслит их не выводит, поэтому словарь явный и общий с подсказками API.
  synonyms: buildSearchSynonyms(),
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
