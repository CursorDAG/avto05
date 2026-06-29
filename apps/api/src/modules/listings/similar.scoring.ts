export const SCORE_SELF_PENALTY = -1000;
export const SCORE_INACTIVE_PENALTY = -1000;

export const SCORE_SAME_CATEGORY = 100;
export const SCORE_SAME_MAKE_AND_MODEL = 80;
export const SCORE_SAME_MAKE_ONLY = 30;
export const SCORE_YEAR_CLOSE = 20;
export const SCORE_YEAR_NEAR = 10;
export const SCORE_PRICE_NARROW = 30;
export const SCORE_PRICE_WIDE = 15;
export const SCORE_SAME_REGION = 15;

export const YEAR_CLOSE_MAX_DIFF = 1;
export const YEAR_NEAR_MAX_DIFF = 3;

export const PRICE_NARROW_LOW_RATIO = 0.8;
export const PRICE_NARROW_HIGH_RATIO = 1.2;
export const PRICE_WIDE_LOW_RATIO = 0.6;
export const PRICE_WIDE_HIGH_RATIO = 1.4;

export type ListingActiveStatus = 'PUBLISHED';

export interface SimilarTarget {
  id: string;
  categoryId: string;
  brandId: string | null;
  modelId: string | null;
  regionId: string;
  year: number | null;
  price: number;
}

export interface SimilarCandidate extends SimilarTarget {
  status: string;
}

function isActive(status: string): boolean {
  return status === 'PUBLISHED';
}

export function scoreSimilar(
  target: SimilarTarget,
  candidate: SimilarCandidate,
): number {
  if (candidate.id === target.id) {
    return SCORE_SELF_PENALTY;
  }
  if (!isActive(candidate.status)) {
    return SCORE_INACTIVE_PENALTY;
  }

  let score = 0;

  if (candidate.categoryId === target.categoryId) {
    score += SCORE_SAME_CATEGORY;
  }

  const sameMake =
    target.brandId !== null &&
    candidate.brandId !== null &&
    target.brandId === candidate.brandId;
  const sameModel =
    target.modelId !== null &&
    candidate.modelId !== null &&
    target.modelId === candidate.modelId;

  if (sameMake && sameModel) {
    score += SCORE_SAME_MAKE_AND_MODEL;
  } else if (sameMake) {
    score += SCORE_SAME_MAKE_ONLY;
  }

  if (target.year !== null && candidate.year !== null) {
    const diff = Math.abs(candidate.year - target.year);
    if (diff <= YEAR_CLOSE_MAX_DIFF) {
      score += SCORE_YEAR_CLOSE;
    } else if (diff <= YEAR_NEAR_MAX_DIFF) {
      score += SCORE_YEAR_NEAR;
    }
  }

  if (target.price > 0 && candidate.price >= 0) {
    const ratio = candidate.price / target.price;
    if (ratio >= PRICE_NARROW_LOW_RATIO && ratio <= PRICE_NARROW_HIGH_RATIO) {
      score += SCORE_PRICE_NARROW;
    } else if (ratio >= PRICE_WIDE_LOW_RATIO && ratio <= PRICE_WIDE_HIGH_RATIO) {
      score += SCORE_PRICE_WIDE;
    }
  }

  if (candidate.regionId === target.regionId) {
    score += SCORE_SAME_REGION;
  }

  return score;
}

export function compareByScoreDesc(
  a: { score: number; id: string },
  b: { score: number; id: string },
): number {
  if (b.score !== a.score) return b.score - a.score;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
