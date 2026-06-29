import { describe, expect, it } from 'vitest';

import {
  ReviewEligibilityError,
  assertNotSelfReview,
  determineReviewType,
  nextStatusOnCreate,
} from '../eligibility.js';

describe('eligibility — assertNotSelfReview', () => {
  it('запрещает отзыв самому себе', () => {
    expect(() => assertNotSelfReview('u1', 'u1')).toThrow(ReviewEligibilityError);
  });

  it('разрешает другому пользователю', () => {
    expect(() => assertNotSelfReview('u1', 'u2')).not.toThrow();
  });
});

describe('eligibility — determineReviewType', () => {
  const conv = { id: 'c1', buyerId: 'buyer', sellerId: 'seller' };

  it('BUYER_TO_SELLER когда автор — buyer, target — seller', () => {
    expect(determineReviewType('buyer', 'seller', conv)).toBe('BUYER_TO_SELLER');
  });

  it('SELLER_TO_BUYER когда автор — seller, target — buyer', () => {
    expect(determineReviewType('seller', 'buyer', conv)).toBe('SELLER_TO_BUYER');
  });

  it('бросает ошибку при несоответствии участников', () => {
    expect(() => determineReviewType('alice', 'seller', conv)).toThrow(
      ReviewEligibilityError,
    );
    expect(() => determineReviewType('buyer', 'alice', conv)).toThrow(
      ReviewEligibilityError,
    );
  });
});

describe('eligibility — nextStatusOnCreate', () => {
  it('PENDING при включённой премодерации', () => {
    expect(nextStatusOnCreate(true)).toBe('PENDING');
  });

  it('APPROVED при выключенной премодерации', () => {
    expect(nextStatusOnCreate(false)).toBe('APPROVED');
  });
});
