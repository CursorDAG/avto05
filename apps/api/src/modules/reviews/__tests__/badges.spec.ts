import { describe, expect, it } from 'vitest';

import { computeSellerBadges } from '../badges.service.js';

const baseFacts = {
  role: 'USER' as const,
  hasVerifiedPhone: false,
  hasApprovedVerification: false,
  isDealer: false,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

describe('computeSellerBadges', () => {
  it('даёт VERIFIED при подтверждённых телефоне и документах', () => {
    const out = computeSellerBadges(
      { ...baseFacts, hasVerifiedPhone: true, hasApprovedVerification: true },
      new Date('2026-01-02T00:00:00.000Z'),
    );
    expect(out.find((b) => b.kind === 'VERIFIED')).toBeDefined();
  });

  it('не даёт VERIFIED только при телефоне без документов', () => {
    const out = computeSellerBadges(
      { ...baseFacts, hasVerifiedPhone: true, hasApprovedVerification: false },
      new Date('2026-01-02T00:00:00.000Z'),
    );
    expect(out.find((b) => b.kind === 'VERIFIED')).toBeUndefined();
  });

  it('даёт DEALER по role=DEALER', () => {
    const out = computeSellerBadges({ ...baseFacts, role: 'DEALER' });
    expect(out.find((b) => b.kind === 'DEALER')).toBeDefined();
  });

  it('даёт DEALER по флагу isDealer', () => {
    const out = computeSellerBadges({ ...baseFacts, isDealer: true });
    expect(out.find((b) => b.kind === 'DEALER')).toBeDefined();
  });

  it('даёт TENURE при возрасте >= 1 год с правильной плюрализацией', () => {
    const yearsAgo = (n: number): Date =>
      new Date(Date.now() - n * 365.25 * 24 * 60 * 60 * 1000);

    const oneYear = computeSellerBadges({ ...baseFacts, createdAt: yearsAgo(1.1) });
    const oneYearBadge = oneYear.find((b) => b.kind === 'TENURE');
    expect(oneYearBadge?.label).toMatch(/1 год/);

    const twoYears = computeSellerBadges({ ...baseFacts, createdAt: yearsAgo(2.1) });
    expect(twoYears.find((b) => b.kind === 'TENURE')?.label).toMatch(/2 года/);

    const fiveYears = computeSellerBadges({ ...baseFacts, createdAt: yearsAgo(5.1) });
    expect(fiveYears.find((b) => b.kind === 'TENURE')?.label).toMatch(/5 лет/);
  });

  it('не даёт TENURE при возрасте < 1 год', () => {
    const out = computeSellerBadges(
      { ...baseFacts, createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
    );
    expect(out.find((b) => b.kind === 'TENURE')).toBeUndefined();
  });

  it('может вернуть все три бейджа одновременно', () => {
    const out = computeSellerBadges(
      {
        role: 'DEALER',
        isDealer: true,
        hasVerifiedPhone: true,
        hasApprovedVerification: true,
        createdAt: new Date(Date.now() - 3 * 365.25 * 24 * 60 * 60 * 1000),
      },
    );
    expect(out.map((b) => b.kind).sort()).toEqual(['DEALER', 'TENURE', 'VERIFIED']);
  });
});
