// [smart-search] Скоринг подсказок поиска.
//
// Каталог маленький (50 марок, ~440 моделей, ~1700 городов), поэтому считаем
// релевантность в памяти, а не в SQL: триграммы плохо работают на коротких
// словах ('kamri' vs 'Camry' = 0.09), а транслит-варианты в SQL не выразить.
//
// Сравнение идёт по всем формам названия (латиница, кириллица, транслит),
// поэтому «камри» → «Camry», «бмв» → «BMW», «веста» → «Vesta».

import {
  normalizeSearchText,
  reverseTransliterate,
  SEARCH_SLANG,
  searchVariants,
  transliterateRu,
} from '@avto05/validators';

export type SuggestType = 'BRAND' | 'MODEL' | 'CITY';

export interface SuggestEntry {
  type: SuggestType;
  id: string;
  label: string;
  secondaryLabel: string | null;
  /** Идентификаторы для перехода фильтром (см. SuggestItem в validators). */
  brandId?: string;
  modelId?: string;
  regionId?: string;
  /** Дополнительный текст, участвующий в сравнении (например, название марки у модели). */
  extraNames?: string[];
  /** Приоритет внутри одинакового score: чем больше, тем выше. */
  weight?: number;
}

export interface ScoredEntry extends SuggestEntry {
  score: number;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  let prev = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    const cur = new Array<number>(b.length + 1);
    cur[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(cur[j - 1]! + 1, prev[j]! + 1, prev[j - 1]! + cost);
    }
    prev = cur;
  }
  return prev[b.length]!;
}

/** Допуск на опечатку растёт вместе с длиной слова. */
function maxDistance(len: number): number {
  if (len <= 3) return 0;
  if (len <= 5) return 1;
  if (len <= 9) return 2;
  return 3;
}

/** 0 — не совпало, больше — релевантнее. */
export function matchScore(query: string, key: string): number {
  if (!query || !key) return 0;
  if (key === query) return 1000;
  if (key.startsWith(query)) return 920 - Math.min(60, key.length - query.length);
  if (key.includes(` ${query}`)) return 880 - Math.min(60, key.length - query.length);
  const tokens = key.split(' ');
  if (tokens.some((t) => t.startsWith(query))) return 850 - Math.min(60, key.length - query.length);
  if (key.includes(query)) return 760 - Math.min(60, key.length - query.length);

  const limit = maxDistance(query.length);
  if (limit > 0) {
    const direct = levenshtein(query, key);
    if (direct <= limit) return 700 - direct * 60;
    for (const token of tokens) {
      if (Math.abs(token.length - query.length) > limit) continue;
      const d = levenshtein(query, token);
      if (d <= limit) return 680 - d * 60;
    }
  }
  return 0;
}

/** Все сравнимые формы названия: латиница, кириллица, транслит. */
export function nameKeys(...names: Array<string | null | undefined>): string[] {
  const keys = new Set<string>();
  for (const name of names) {
    if (!name) continue;
    const normalized = normalizeSearchText(name);
    if (!normalized) continue;
    keys.add(normalized);
    keys.add(transliterateRu(normalized).replace(/\s+/g, ' ').trim());
    keys.add(reverseTransliterate(normalized).replace(/\s+/g, ' ').trim());
  }
  keys.delete('');
  return Array.from(keys);
}

/** Формы запроса + раскрытие разговорных названий. */
export function queryKeys(input: string): string[] {
  const keys = new Set<string>(searchVariants(input));
  const normalized = normalizeSearchText(input);
  const slang = SEARCH_SLANG[normalized] ?? SEARCH_SLANG[reverseTransliterate(normalized)];
  if (slang) {
    for (const v of searchVariants(slang)) keys.add(v);
  }
  return Array.from(keys);
}

export function scoreEntry(entry: SuggestEntry, keys: string[]): number {
  const candidateKeys = nameKeys(entry.label, ...(entry.extraNames ?? []));
  let best = 0;
  for (const q of keys) {
    for (const k of candidateKeys) {
      const score = matchScore(q, k);
      if (score > best) best = score;
    }
  }
  if (best === 0) return 0;
  return best + (entry.weight ?? 0);
}

const TYPE_LIMIT: Record<SuggestType, number> = { BRAND: 3, MODEL: 5, CITY: 3 };
const TYPE_ORDER: Record<SuggestType, number> = { BRAND: 0, MODEL: 1, CITY: 2 };

/** Ранжирует и обрезает выдачу: марки → модели → города, с квотой на тип. */
export function rankSuggestions(entries: SuggestEntry[], query: string, limit = 10): ScoredEntry[] {
  const keys = queryKeys(query);
  if (keys.length === 0) return [];

  const scored: ScoredEntry[] = [];
  for (const entry of entries) {
    const score = scoreEntry(entry, keys);
    if (score > 0) scored.push({ ...entry, score });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (TYPE_ORDER[a.type] !== TYPE_ORDER[b.type]) return TYPE_ORDER[a.type] - TYPE_ORDER[b.type];
    return a.label.localeCompare(b.label, 'ru');
  });

  const perType: Record<SuggestType, number> = { BRAND: 0, MODEL: 0, CITY: 0 };
  const out: ScoredEntry[] = [];
  for (const item of scored) {
    if (perType[item.type] >= TYPE_LIMIT[item.type]) continue;
    perType[item.type] += 1;
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}
