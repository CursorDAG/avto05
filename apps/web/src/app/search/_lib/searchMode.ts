import type { SearchFilters } from './filters';

/**
 * «Жёсткие» фильтры — всё, что пользователь выбрал явно. Каскадный
 * /listings/smart ищет по свободному тексту и намеренно ослабляет условия,
 * поэтому вместе с ним такие фильтры теряются (город, цена, марка и т.д.).
 * Обычный /listings применяет их строго — в том числе вместе с q.
 */
export function hasHardFilters(filters: SearchFilters): boolean {
  const hasEnums =
    (filters.bodyType?.length ?? 0) > 0 ||
    (filters.fuelType?.length ?? 0) > 0 ||
    (filters.transmission?.length ?? 0) > 0 ||
    (filters.drive?.length ?? 0) > 0 ||
    (filters.condition?.length ?? 0) > 0 ||
    (filters.vehicleAccounting?.length ?? 0) > 0 ||
    (filters.partCondition?.length ?? 0) > 0 ||
    (filters.partOriginality?.length ?? 0) > 0;

  return (
    Boolean(hasEnums) ||
    filters.cityId !== undefined ||
    filters.regionId !== undefined ||
    filters.brandId !== undefined ||
    filters.modelId !== undefined ||
    filters.generationId !== undefined ||
    filters.categoryId !== undefined ||
    filters.yearFrom !== undefined ||
    filters.yearTo !== undefined ||
    filters.priceFrom !== undefined ||
    filters.priceTo !== undefined ||
    filters.mileageFrom !== undefined ||
    filters.mileageTo !== undefined ||
    filters.engineVolumeFrom !== undefined ||
    filters.engineVolumeTo !== undefined ||
    filters.enginePowerFrom !== undefined ||
    filters.enginePowerTo !== undefined ||
    filters.isNegotiable !== undefined ||
    filters.onlyWithPhoto !== undefined ||
    filters.customsCleared !== undefined ||
    filters.kind !== undefined ||
    filters.partCategorySlug !== undefined ||
    filters.partNumber !== undefined ||
    filters.partBrand !== undefined ||
    filters.compatibleBrandId !== undefined ||
    filters.compatibleModelId !== undefined ||
    filters.sort !== undefined
  );
}

/**
 * Каскадный поиск уместен только для чистого текста: он ослабляет запрос
 * ступенями и не умеет применять явные фильтры. Наличие любого из них —
 * однозначный повод идти в /listings. Единая точка истины для SSR и клиента,
 * иначе серверная и клиентская выдача расходятся.
 */
export function shouldUseSmartSearch(filters: SearchFilters): boolean {
  if (!filters.q || filters.q.trim().length === 0) return false;
  return !hasHardFilters(filters);
}
