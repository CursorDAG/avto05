import { describe, expect, it } from 'vitest';

import { parseSearchFilters } from './filters';
import { hasHardFilters, shouldUseSmartSearch } from './searchMode';

const HARD_FILTER_QUERIES = [
  'cityId=city-1',
  'regionId=region-1',
  'brandId=brand-1',
  'modelId=model-1',
  'generationId=gen-1',
  'categoryId=cat-1',
  'priceFrom=100000',
  'priceTo=500000',
  'yearFrom=2010',
  'yearTo=2015',
  'mileageFrom=1000',
  'mileageTo=200000',
  'engineVolumeFrom=1.6',
  'engineVolumeTo=3.0',
  'enginePowerFrom=100',
  'enginePowerTo=250',
  'bodyType=SEDAN',
  'fuelType=PETROL',
  'transmission=AUTOMATIC',
  'drive=FWD',
  'condition=USED',
  'isNegotiable=true',
  'onlyWithPhoto=false',
  'customsCleared=false',
  'vehicleAccounting=RU',
  'kind=PART',
  'partCategorySlug=parts/engine',
  'partCondition=USED',
  'partOriginality=OEM',
  'partNumber=1234567890',
  'partBrand=Bosch',
  'compatibleBrandId=brand-2',
  'compatibleModelId=model-2',
  'sort=PRICE_ASC',
];

describe('shouldUseSmartSearch', () => {
  it('каскадный поиск — только для чистого текстового запроса', () => {
    expect(shouldUseSmartSearch(parseSearchFilters(new URLSearchParams('q=приора')))).toBe(true);
  });

  it('без текста обычный список, даже если фильтров нет', () => {
    expect(shouldUseSmartSearch(parseSearchFilters(new URLSearchParams('')))).toBe(false);
    expect(shouldUseSmartSearch(parseSearchFilters(new URLSearchParams('cityId=city-1')))).toBe(
      false,
    );
  });

  // Регрессия: q + выбранный город уходил в /listings/smart, который фильтр
  // города не принимает, и пользователь видел объявления из других городов.
  it('q + город — обычный список, а не каскад', () => {
    const filters = parseSearchFilters(new URLSearchParams('q=приора&cityId=city-1'));
    expect(shouldUseSmartSearch(filters)).toBe(false);
  });

  it.each(HARD_FILTER_QUERIES)('q + %s — обычный список', (query) => {
    const filters = parseSearchFilters(new URLSearchParams(`q=приора&${query}`));
    expect(shouldUseSmartSearch(filters)).toBe(false);
  });

  it('пагинация не мешает каскадному поиску', () => {
    const filters = parseSearchFilters(new URLSearchParams('q=приора&cursor=abc123&limit=12'));
    expect(shouldUseSmartSearch(filters)).toBe(true);
  });

  it('пробельный q не считается поисковым запросом', () => {
    const filters = parseSearchFilters(new URLSearchParams('q=%20'));
    expect(shouldUseSmartSearch(filters)).toBe(false);
  });

  it('год внутри текста превращается в жёсткий фильтр года', () => {
    const filters = parseSearchFilters(new URLSearchParams('q=приора+2012'));
    expect(filters.q).toBe('приора');
    expect(filters.yearFrom).toBe(2012);
    expect(filters.yearTo).toBe(2012);
    expect(shouldUseSmartSearch(filters)).toBe(false);
  });
});

describe('hasHardFilters', () => {
  it('пустые фильтры не считаются жёсткими', () => {
    expect(hasHardFilters({ q: 'приора' })).toBe(false);
    expect(hasHardFilters({ q: 'приора', sort: undefined })).toBe(false);
  });

  it('явный false — тоже фильтр, а не «не задано»', () => {
    expect(hasHardFilters({ q: 'приора', onlyWithPhoto: false })).toBe(true);
    expect(hasHardFilters({ q: 'приора', isNegotiable: false })).toBe(true);
    expect(hasHardFilters({ q: 'приора', customsCleared: false })).toBe(true);
  });

  it('пустые массивы фильтров не считаются выбранными', () => {
    expect(hasHardFilters({ q: 'приора', bodyType: [], fuelType: [] })).toBe(false);
  });
});
