import { describe, expect, it } from 'vitest';

import {
  SCORE_INACTIVE_PENALTY,
  SCORE_SAME_CATEGORY,
  SCORE_SAME_MAKE_AND_MODEL,
  SCORE_SAME_MAKE_ONLY,
  SCORE_SAME_REGION,
  SCORE_PRICE_NARROW,
  SCORE_PRICE_WIDE,
  SCORE_SELF_PENALTY,
  SCORE_YEAR_CLOSE,
  SCORE_YEAR_NEAR,
  compareByScoreDesc,
  scoreSimilar,
  type SimilarCandidate,
  type SimilarTarget,
} from '../similar.scoring.js';

const target: SimilarTarget = {
  id: 'T',
  categoryId: 'cat-cars',
  brandId: 'brand-toyota',
  modelId: 'model-camry',
  regionId: 'region-dag',
  year: 2020,
  price: 1_000_000,
};

function candidate(overrides: Partial<SimilarCandidate>): SimilarCandidate {
  return {
    id: 'C',
    categoryId: 'cat-cars',
    brandId: 'brand-toyota',
    modelId: 'model-camry',
    regionId: 'region-dag',
    year: 2020,
    price: 1_000_000,
    status: 'PUBLISHED',
    ...overrides,
  };
}

describe('scoreSimilar — weighted content-based score', () => {
  it('same category + make/model + year + close price + region → максимум', () => {
    const cand = candidate({});
    expect(scoreSimilar(target, cand)).toBe(
      SCORE_SAME_CATEGORY +
        SCORE_SAME_MAKE_AND_MODEL +
        SCORE_YEAR_CLOSE +
        SCORE_PRICE_NARROW +
        SCORE_SAME_REGION,
    );
  });

  it('same category, другой make → только категория + цена + регион', () => {
    const cand = candidate({
      brandId: 'brand-honda',
      modelId: 'model-accord',
    });
    expect(scoreSimilar(target, cand)).toBe(
      SCORE_SAME_CATEGORY +
        SCORE_YEAR_CLOSE +
        SCORE_PRICE_NARROW +
        SCORE_SAME_REGION,
    );
  });

  it('same make, другой model → +30 за марку, без +80', () => {
    const cand = candidate({ modelId: 'model-corolla' });
    expect(scoreSimilar(target, cand)).toBe(
      SCORE_SAME_CATEGORY +
        SCORE_SAME_MAKE_ONLY +
        SCORE_YEAR_CLOSE +
        SCORE_PRICE_NARROW +
        SCORE_SAME_REGION,
    );
  });

  it('self (id совпал) → -1000 независимо от остальных полей', () => {
    const cand = candidate({ id: 'T' });
    expect(scoreSimilar(target, cand)).toBe(SCORE_SELF_PENALTY);
  });

  it('статус != PUBLISHED → -1000', () => {
    for (const status of ['DRAFT', 'ARCHIVED', 'SOLD', 'EXPIRED', 'REJECTED']) {
      const cand = candidate({ status });
      expect(scoreSimilar(target, cand)).toBe(SCORE_INACTIVE_PENALTY);
    }
  });

  it('year diff = 2 → +10 (near bin, не close)', () => {
    const cand = candidate({ year: 2022 });
    expect(scoreSimilar(target, cand)).toBe(
      SCORE_SAME_CATEGORY +
        SCORE_SAME_MAKE_AND_MODEL +
        SCORE_YEAR_NEAR +
        SCORE_PRICE_NARROW +
        SCORE_SAME_REGION,
    );
  });

  it('year diff = 5 → 0 за год', () => {
    const cand = candidate({ year: 2015 });
    expect(scoreSimilar(target, cand)).toBe(
      SCORE_SAME_CATEGORY +
        SCORE_SAME_MAKE_AND_MODEL +
        SCORE_PRICE_NARROW +
        SCORE_SAME_REGION,
    );
  });

  it('price в широком bin (ratio 1.35) → +15, не +30', () => {
    const cand = candidate({ price: 1_350_000 });
    expect(scoreSimilar(target, cand)).toBe(
      SCORE_SAME_CATEGORY +
        SCORE_SAME_MAKE_AND_MODEL +
        SCORE_YEAR_CLOSE +
        SCORE_PRICE_WIDE +
        SCORE_SAME_REGION,
    );
  });

  it('price вне обоих bins (ratio 2.0) → 0 за цену', () => {
    const cand = candidate({ price: 2_000_000 });
    expect(scoreSimilar(target, cand)).toBe(
      SCORE_SAME_CATEGORY +
        SCORE_SAME_MAKE_AND_MODEL +
        SCORE_YEAR_CLOSE +
        SCORE_SAME_REGION,
    );
  });

  it('другой регион → без +15 за region', () => {
    const cand = candidate({ regionId: 'region-moscow' });
    expect(scoreSimilar(target, cand)).toBe(
      SCORE_SAME_CATEGORY +
        SCORE_SAME_MAKE_AND_MODEL +
        SCORE_YEAR_CLOSE +
        SCORE_PRICE_NARROW,
    );
  });

  it('target без make/model — только категория + цена + год + регион', () => {
    const anon: SimilarTarget = {
      ...target,
      brandId: null,
      modelId: null,
    };
    const cand = candidate({});
    expect(scoreSimilar(anon, cand)).toBe(
      SCORE_SAME_CATEGORY +
        SCORE_YEAR_CLOSE +
        SCORE_PRICE_NARROW +
        SCORE_SAME_REGION,
    );
  });

  it('границы: ratio ровно 0.8 → +30, ровно 0.6 → +15', () => {
    const lower = candidate({ price: 800_000 });
    expect(scoreSimilar(target, lower)).toBe(
      SCORE_SAME_CATEGORY +
        SCORE_SAME_MAKE_AND_MODEL +
        SCORE_YEAR_CLOSE +
        SCORE_PRICE_NARROW +
        SCORE_SAME_REGION,
    );

    const wide = candidate({ price: 600_000 });
    expect(scoreSimilar(target, wide)).toBe(
      SCORE_SAME_CATEGORY +
        SCORE_SAME_MAKE_AND_MODEL +
        SCORE_YEAR_CLOSE +
        SCORE_PRICE_WIDE +
        SCORE_SAME_REGION,
    );
  });

  it('year null у target — игнорируем год', () => {
    const noYear: SimilarTarget = { ...target, year: null };
    const cand = candidate({ year: null });
    expect(scoreSimilar(noYear, cand)).toBe(
      SCORE_SAME_CATEGORY +
        SCORE_SAME_MAKE_AND_MODEL +
        SCORE_PRICE_NARROW +
        SCORE_SAME_REGION,
    );
  });
});

describe('compareByScoreDesc', () => {
  it('сортирует по score DESC', () => {
    const input = [
      { id: 'a', score: 100 },
      { id: 'b', score: 200 },
      { id: 'c', score: 50 },
    ];
    input.sort(compareByScoreDesc);
    expect(input.map((x) => x.id)).toEqual(['b', 'a', 'c']);
  });

  it('тай-брейк по id возрастанию для детерминизма', () => {
    const input = [
      { id: 'b', score: 100 },
      { id: 'a', score: 100 },
    ];
    input.sort(compareByScoreDesc);
    expect(input.map((x) => x.id)).toEqual(['a', 'b']);
  });
});
