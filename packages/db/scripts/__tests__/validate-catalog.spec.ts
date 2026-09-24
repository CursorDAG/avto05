import { describe, expect, it } from 'vitest';

import { validate, type CatalogDataset } from '../validate-catalog.js';

function dataset(overrides: Partial<CatalogDataset> = {}): CatalogDataset {
  return {
    brands: [
      {
        slug: 'lada',
        name_ru: 'LADA (ВАЗ)',
        name_en: 'Lada',
        country: 'RU',
        source_url: 'https://en.wikipedia.org/wiki/Lada',
      },
    ],
    models: [
      {
        brand_slug: 'lada',
        slug: 'granta',
        name: 'Granta',
        body_types_csv: 'SEDAN|HATCHBACK',
        year_start: '2011',
        year_end: '',
        source_url: 'https://en.wikipedia.org/wiki/Lada_Granta',
      },
    ],
    generations: [
      {
        brand_slug: 'lada',
        model_slug: 'granta',
        name: 'Mk1',
        year_start: '2011',
        year_end: '2018',
        is_current: 'false',
        source_url: 'https://en.wikipedia.org/wiki/Lada_Granta',
      },
      {
        brand_slug: 'lada',
        model_slug: 'granta',
        name: 'Mk2 (FL)',
        year_start: '2018',
        year_end: '',
        is_current: 'true',
        source_url: 'https://en.wikipedia.org/wiki/Lada_Granta',
      },
    ],
    regions: [
      {
        iso: 'RU-DA',
        name: 'Республика Дагестан',
        priority_weight: '1',
        source_url: 'https://en.wikipedia.org/wiki/Dagestan',
      },
    ],
    cities: [
      {
        region_iso: 'RU-DA',
        name: 'Махачкала',
        lat: '42.9831',
        lng: '47.5045',
        type: 'CITY',
        population: '604266',
        popular: 'true',
        source_url: 'https://en.wikipedia.org/wiki/Makhachkala',
      },
    ],
    priority: [{ brand: 'lada', model: 'granta' }],
    ...overrides,
  };
}

describe('validate', () => {
  it('passes a clean dataset', () => {
    expect(validate(dataset())).toEqual([]);
  });

  it('catches duplicate brand slug', () => {
    const d = dataset({
      brands: [
        ...dataset().brands,
        { ...dataset().brands[0]! },
      ],
    });
    const issues = validate(d);
    expect(issues.some((i) => i.message.includes('duplicate slug'))).toBe(true);
  });

  it('catches unknown brand_slug in models', () => {
    const d = dataset({
      models: [{ ...dataset().models[0]!, brand_slug: 'ghost' }],
    });
    const issues = validate(d);
    expect(issues.some((i) => i.message.includes('unknown brand_slug'))).toBe(true);
  });

  it('catches body type out of enum', () => {
    const d = dataset({
      models: [{ ...dataset().models[0]!, body_types_csv: 'SEDAN|SPACESHIP' }],
    });
    const issues = validate(d);
    expect(issues.some((i) => i.message.includes('unknown body type'))).toBe(true);
  });

  it('catches year_end < year_start', () => {
    const d = dataset({
      models: [{ ...dataset().models[0]!, year_start: '2020', year_end: '2010' }],
    });
    const issues = validate(d);
    expect(issues.some((i) => i.message.includes('year_end < year_start'))).toBe(true);
  });

  it('catches is_current=true with year_end', () => {
    const d = dataset({
      generations: [
        {
          ...dataset().generations[0]!,
          is_current: 'true',
          year_end: '2020',
        },
      ],
    });
    const issues = validate(d);
    expect(issues.some((i) => i.message.includes('is_current=true'))).toBe(true);
  });

  it('catches missing priority model', () => {
    const d = dataset({
      priority: [{ brand: 'lada', model: 'vesta' }],
    });
    const issues = validate(d);
    expect(issues.some((i) => i.message.includes('priority model'))).toBe(true);
  });

  it('catches non-https source_url', () => {
    const d = dataset({
      brands: [{ ...dataset().brands[0]!, source_url: 'ftp://example.com' }],
    });
    const issues = validate(d);
    expect(issues.some((i) => i.column === 'source_url')).toBe(true);
  });

  it('catches invalid region iso', () => {
    const d = dataset({
      regions: [{ ...dataset().regions[0]!, iso: 'XX-1' }],
    });
    const issues = validate(d);
    expect(issues.some((i) => i.file === 'regions.csv' && i.column === 'iso')).toBe(true);
  });

  it('catches duplicate region iso', () => {
    const d = dataset({
      regions: [...dataset().regions, { ...dataset().regions[0]! }],
    });
    const issues = validate(d);
    expect(issues.some((i) => i.message.includes('duplicate iso'))).toBe(true);
  });

  it('catches city referencing unknown region', () => {
    const d = dataset({
      cities: [{ ...dataset().cities[0]!, region_iso: 'RU-XX' }],
    });
    const issues = validate(d);
    expect(issues.some((i) => i.message.includes('unknown region_iso'))).toBe(true);
  });

  it('catches city with missing coordinates', () => {
    const d = dataset({
      cities: [{ ...dataset().cities[0]!, lat: '', lng: '' }],
    });
    const issues = validate(d);
    expect(issues.some((i) => i.column === 'lat')).toBe(true);
    expect(issues.some((i) => i.column === 'lng')).toBe(true);
  });

  it('catches city lat out of range', () => {
    const d = dataset({
      cities: [{ ...dataset().cities[0]!, lat: '200' }],
    });
    const issues = validate(d);
    expect(issues.some((i) => i.column === 'lat')).toBe(true);
  });

  it('catches duplicate city in same region', () => {
    const d = dataset({
      cities: [...dataset().cities, { ...dataset().cities[0]! }],
    });
    const issues = validate(d);
    expect(issues.some((i) => i.message.includes('duplicate'))).toBe(true);
  });
});
