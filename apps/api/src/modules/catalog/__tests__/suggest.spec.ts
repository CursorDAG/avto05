import {
  buildSearchText,
  normalizeSearchText,
  reverseTransliterate,
  searchKey,
  searchVariants,
  transliterateRu,
} from '@avto05/validators';
import { describe, expect, it } from 'vitest';

import { nameKeys, rankSuggestions, type SuggestEntry } from '../suggest.js';

const ENTRIES: SuggestEntry[] = [
  { type: 'BRAND', id: 'b-lada', label: 'LADA (ВАЗ)', secondaryLabel: null, weight: 200 },
  { type: 'BRAND', id: 'b-bmw', label: 'BMW', secondaryLabel: null, weight: 200 },
  { type: 'BRAND', id: 'b-mb', label: 'Mercedes-Benz', secondaryLabel: null, weight: 200 },
  { type: 'BRAND', id: 'b-toyota', label: 'Toyota', secondaryLabel: null, weight: 200 },
  {
    type: 'MODEL',
    id: 'm-vesta',
    label: 'LADA (ВАЗ) Vesta',
    secondaryLabel: 'LADA (ВАЗ)',
    extraNames: ['Vesta'],
    weight: 100,
  },
  {
    type: 'MODEL',
    id: 'm-camry',
    label: 'Toyota Camry',
    secondaryLabel: 'Toyota',
    extraNames: ['Camry'],
    weight: 100,
  },
  {
    type: 'MODEL',
    id: 'm-lc',
    label: 'Toyota Land Cruiser',
    secondaryLabel: 'Toyota',
    extraNames: ['Land Cruiser'],
    weight: 100,
  },
  { type: 'CITY', id: 'c-mk', label: 'Махачкала', secondaryLabel: 'Дагестан', weight: 20 },
  { type: 'CITY', id: 'c-aladash', label: 'Аладаш', secondaryLabel: 'Дагестан', weight: 0 },
];

function labels(query: string): string[] {
  return rankSuggestions(ENTRIES, query).map((i) => i.label);
}

describe('search-text', () => {
  it('normalizes case, ё and punctuation', () => {
    expect(normalizeSearchText('  Ёлка, Мерседес-Бенц! ')).toBe('елка мерседес бенц');
  });

  it('transliterates Cyrillic to Latin', () => {
    expect(transliterateRu('веста')).toBe('vesta');
    expect(transliterateRu('лада')).toBe('lada');
  });

  it('reverse-transliterates catalog names so «камри» matches «Camry»', () => {
    expect(reverseTransliterate('camry')).toBe('камри');
    expect(reverseTransliterate('bmw')).toBe('бмв');
    expect(reverseTransliterate('vesta')).toBe('веста');
  });

  it('is idempotent for searchKey', () => {
    const once = searchKey('Mercedes-Benz E-Class');
    expect(searchKey(once)).toBe(once);
  });

  it('produces both scripts as query variants', () => {
    expect(searchVariants('веста')).toContain('vesta');
    expect(searchVariants('camry')).toContain('камри');
  });

  it('indexes original, Latin and Cyrillic forms', () => {
    const text = buildSearchText(['Camry']);
    expect(text).toContain('camry');
    expect(text).toContain('камри');
  });
});

describe('suggest ranking', () => {
  it('finds Vesta by the Russian spelling «веста»', () => {
    expect(labels('веста')[0]).toBe('LADA (ВАЗ) Vesta');
  });

  it('finds BMW by «бмв»', () => {
    expect(labels('бмв')[0]).toBe('BMW');
  });

  it('finds Camry by «камри» (different transliteration)', () => {
    expect(labels('камри')[0]).toBe('Toyota Camry');
  });

  it('finds Mercedes-Benz by «мерседес»', () => {
    expect(labels('мерседес')[0]).toBe('Mercedes-Benz');
  });

  it('expands slang «крузак» to Land Cruiser', () => {
    expect(labels('крузак')[0]).toBe('Toyota Land Cruiser');
  });

  it('matches cities in Cyrillic', () => {
    expect(labels('махачкала')[0]).toBe('Махачкала');
  });

  it('ranks the brand above noisy city matches', () => {
    const result = labels('лада');
    expect(result[0]).toBe('LADA (ВАЗ)');
    const brandIndex = result.indexOf('LADA (ВАЗ)');
    const cityIndex = result.indexOf('Аладаш');
    expect(brandIndex).toBeLessThan(cityIndex === -1 ? Number.MAX_SAFE_INTEGER : cityIndex);
  });

  it('returns nothing for a query that matches nothing', () => {
    expect(labels('zzzzzzzz')).toEqual([]);
  });

  it('builds comparable keys in both scripts', () => {
    const keys = nameKeys('Toyota Camry');
    expect(keys).toContain('toyota camry');
    expect(keys.some((k) => k.includes('камри'))).toBe(true);
  });
});
