import { describe, expect, it } from 'vitest';

import { computeAverage } from '../rating.js';

describe('rating — computeAverage', () => {
  it('возвращает 0/0 для пустого набора', () => {
    expect(computeAverage([])).toEqual({ average: 0, count: 0 });
  });

  it('считает целое среднее точно', () => {
    expect(computeAverage([{ rating: 5 }, { rating: 5 }, { rating: 5 }])).toEqual({
      average: 5,
      count: 3,
    });
  });

  it('округляет до 2 знаков', () => {
    // (5 + 4 + 3) / 3 = 4
    expect(computeAverage([{ rating: 5 }, { rating: 4 }, { rating: 3 }])).toEqual({
      average: 4,
      count: 3,
    });
    // (5 + 4 + 4) / 3 = 4.333... -> 4.33
    expect(computeAverage([{ rating: 5 }, { rating: 4 }, { rating: 4 }])).toEqual({
      average: 4.33,
      count: 3,
    });
  });

  it('игнорирует только REJECTED — каллер фильтрует, среднее считаем по тому что дали', () => {
    expect(computeAverage([{ rating: 1 }])).toEqual({ average: 1, count: 1 });
  });
});
