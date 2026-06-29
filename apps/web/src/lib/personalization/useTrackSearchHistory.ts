'use client';

import { useEffect, useRef } from 'react';

import { addSearchSnapshot, isTrivialSnapshot, type SearchSnapshot } from './searchHistory';

interface SearchFiltersInput {
  brandId?: string;
  modelId?: string;
  categoryId?: string;
  bodyType?: string[];
  fuelType?: string[];
  transmission?: string[];
  drive?: string[];
  priceFrom?: number;
  priceTo?: number;
  yearFrom?: number;
  yearTo?: number;
  regionId?: string;
  cityId?: string;
}

function toSnapshot(filters: SearchFiltersInput): Omit<SearchSnapshot, 'ts'> {
  return {
    ...(filters.brandId ? { brandId: filters.brandId } : {}),
    ...(filters.modelId ? { modelId: filters.modelId } : {}),
    ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
    ...(filters.regionId ? { regionId: filters.regionId } : {}),
    ...(filters.cityId ? { cityId: filters.cityId } : {}),
    ...(filters.bodyType?.length ? { bodyType: filters.bodyType } : {}),
    ...(filters.fuelType?.length ? { fuelType: filters.fuelType } : {}),
    ...(filters.transmission?.length ? { transmission: filters.transmission } : {}),
    ...(filters.drive?.length ? { drive: filters.drive } : {}),
    ...(filters.priceFrom !== undefined ? { priceFrom: filters.priceFrom } : {}),
    ...(filters.priceTo !== undefined ? { priceTo: filters.priceTo } : {}),
    ...(filters.yearFrom !== undefined ? { yearFrom: filters.yearFrom } : {}),
    ...(filters.yearTo !== undefined ? { yearTo: filters.yearTo } : {}),
  };
}

function snapshotKey(s: Omit<SearchSnapshot, 'ts'>): string {
  return JSON.stringify({
    b: s.brandId ?? null,
    m: s.modelId ?? null,
    c: s.categoryId ?? null,
    r: s.regionId ?? null,
    ci: s.cityId ?? null,
    bt: s.bodyType ? [...s.bodyType].sort() : null,
    ft: s.fuelType ? [...s.fuelType].sort() : null,
    tr: s.transmission ? [...s.transmission].sort() : null,
    dr: s.drive ? [...s.drive].sort() : null,
    pf: s.priceFrom ?? null,
    pt: s.priceTo ?? null,
    yf: s.yearFrom ?? null,
    yt: s.yearTo ?? null,
  });
}

export function useTrackSearchHistory(filters: SearchFiltersInput, ready: boolean): void {
  const lastKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!ready) return;
    const snap = toSnapshot(filters);
    if (isTrivialSnapshot({ ...snap, ts: 0 })) return;
    const key = snapshotKey(snap);
    if (key === lastKeyRef.current) return;
    lastKeyRef.current = key;
    addSearchSnapshot(snap);
  }, [
    ready,
    filters.brandId,
    filters.modelId,
    filters.categoryId,
    filters.regionId,
    filters.cityId,
    filters.priceFrom,
    filters.priceTo,
    filters.yearFrom,
    filters.yearTo,
    JSON.stringify(filters.bodyType ?? null),
    JSON.stringify(filters.fuelType ?? null),
    JSON.stringify(filters.transmission ?? null),
    JSON.stringify(filters.drive ?? null),
  ]);
}
