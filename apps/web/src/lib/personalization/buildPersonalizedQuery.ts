import type { SearchSnapshot } from './searchHistory';

export interface PersonalizedQuery {
  brandId?: string;
  categoryId?: string;
  priceFrom?: number;
  priceTo?: number;
  topBrandCount: number;
  topCategoryCount: number;
  hasPriceSignal: boolean;
}

function topByFrequency<T extends string | number>(values: T[]): { value: T; count: number } | null {
  if (values.length === 0) return null;
  const counts = new Map<T, number>();
  for (const v of values) {
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  let best: T | null = null;
  let bestCount = 0;
  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best === null ? null : { value: best, count: bestCount };
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    const lo = sorted[mid - 1] ?? sorted[mid];
    const hi = sorted[mid];
    if (lo === undefined || hi === undefined) return null;
    return Math.round((lo + hi) / 2);
  }
  return sorted[mid] ?? null;
}

export function buildPersonalizedQuery(history: SearchSnapshot[]): PersonalizedQuery {
  const result: PersonalizedQuery = {
    topBrandCount: 0,
    topCategoryCount: 0,
    hasPriceSignal: false,
  };
  if (history.length === 0) return result;

  const brandIds = history.map((s) => s.brandId).filter((v): v is string => Boolean(v));
  const categoryIds = history.map((s) => s.categoryId).filter((v): v is string => Boolean(v));

  const topBrand = topByFrequency(brandIds);
  if (topBrand) {
    result.brandId = topBrand.value;
    result.topBrandCount = topBrand.count;
  }

  const topCategory = topByFrequency(categoryIds);
  if (topCategory) {
    result.categoryId = topCategory.value;
    result.topCategoryCount = topCategory.count;
  }

  const priceFroms = history.map((s) => s.priceFrom).filter((v): v is number => typeof v === 'number');
  const priceTos = history.map((s) => s.priceTo).filter((v): v is number => typeof v === 'number');

  if (priceFroms.length >= 3 || priceTos.length >= 3) {
    const fromMedian = priceFroms.length >= 3 ? median(priceFroms) : null;
    const toMedian = priceTos.length >= 3 ? median(priceTos) : null;
    if (fromMedian !== null) {
      result.priceFrom = Math.max(0, Math.round(fromMedian * 0.7));
      result.hasPriceSignal = true;
    }
    if (toMedian !== null) {
      result.priceTo = Math.round(toMedian * 1.3);
      result.hasPriceSignal = true;
    }
  }

  return result;
}

export function deterministicShuffle<T extends { id: string }>(items: T[], seed: string): T[] {
  if (items.length <= 1) return items;
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    hash = (hash * 1103515245 + 12345) >>> 0;
    const j = hash % (i + 1);
    const a = result[i];
    const b = result[j];
    if (a === undefined || b === undefined) continue;
    result[i] = b;
    result[j] = a;
  }
  return result;
}

export function dedupById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

export function interleavePersonalized<T extends { id: string }>(
  matched: T[],
  fresh: T[],
  total: number,
  seed: string,
): T[] {
  const merged = dedupById([...matched, ...fresh]);
  const trimmed = merged.slice(0, total);
  if (trimmed.length <= 2) return trimmed;
  return deterministicShuffle(trimmed, seed);
}
