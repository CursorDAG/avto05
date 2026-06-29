// [track-K] Scoring юнит-тесты. Покрывают детерминированность сигналов и
// корректное суммирование весов.

import { describe, expect, it } from 'vitest';

import { scoreListing, SIGNAL_WEIGHTS, type ScoringSignals } from '../scoring.js';

const empty: ScoringSignals = {
  newUserUnder24h: false,
  hasDuplicatePhoto: false,
  duplicatePhotoMatchCount: 0,
  hasDuplicateText: false,
  duplicateTextHamming: null,
  ipBlacklistHit: false,
  phoneBlacklistHit: false,
  emailBlacklistHit: false,
  multiAccountFingerprint: false,
  multiAccountUsersCount: 0,
  contactSharedMessages: 0,
};

describe('scoreListing', () => {
  it('пустые сигналы → score=0', () => {
    const r = scoreListing(empty);
    expect(r.score).toBe(0);
    expect(r.signals).toHaveLength(0);
  });

  it('новый юзер < 24ч добавляет 15', () => {
    const r = scoreListing({ ...empty, newUserUnder24h: true });
    expect(r.score).toBe(SIGNAL_WEIGHTS.NEW_USER_UNDER_24H);
    expect(r.signals[0]?.code).toBe('NEW_USER_UNDER_24H');
  });

  it('дубль фото добавляет 35', () => {
    const r = scoreListing({ ...empty, hasDuplicatePhoto: true, duplicatePhotoMatchCount: 2 });
    expect(r.score).toBe(SIGNAL_WEIGHTS.DUPLICATE_PHOTO);
  });

  it('blacklist (любой канал) добавляет 50 единожды', () => {
    const r1 = scoreListing({ ...empty, ipBlacklistHit: true });
    const r2 = scoreListing({
      ...empty,
      ipBlacklistHit: true,
      phoneBlacklistHit: true,
      emailBlacklistHit: true,
    });
    expect(r1.score).toBe(SIGNAL_WEIGHTS.BLACKLIST_HIT);
    expect(r2.score).toBe(SIGNAL_WEIGHTS.BLACKLIST_HIT);
  });

  it('multi-account FP добавляет 30', () => {
    const r = scoreListing({
      ...empty,
      multiAccountFingerprint: true,
      multiAccountUsersCount: 3,
    });
    expect(r.score).toBe(SIGNAL_WEIGHTS.MULTI_ACCOUNT_FP);
  });

  it('contact-shared >= 3 добавляет 10, < 3 — нет', () => {
    expect(scoreListing({ ...empty, contactSharedMessages: 2 }).score).toBe(0);
    expect(scoreListing({ ...empty, contactSharedMessages: 3 }).score).toBe(
      SIGNAL_WEIGHTS.CONTACT_SHARED_HISTORY,
    );
  });

  it('кейс «новый юзер + дубль фото» → 50', () => {
    const r = scoreListing({
      ...empty,
      newUserUnder24h: true,
      hasDuplicatePhoto: true,
      duplicatePhotoMatchCount: 1,
    });
    expect(r.score).toBe(SIGNAL_WEIGHTS.NEW_USER_UNDER_24H + SIGNAL_WEIGHTS.DUPLICATE_PHOTO);
  });

  it('критичный кейс: blacklist + multi-account + дубль текста + новый юзер → 100 (cap)', () => {
    const r = scoreListing({
      ...empty,
      newUserUnder24h: true,
      hasDuplicateText: true,
      duplicateTextHamming: 1,
      ipBlacklistHit: true,
      multiAccountFingerprint: true,
      multiAccountUsersCount: 5,
    });
    // 15 + 25 + 50 + 30 = 120 → cap до 100
    expect(r.score).toBe(100);
  });

  it('детерминированность: одинаковые сигналы — одинаковый score и порядок signals', () => {
    const a = scoreListing({ ...empty, hasDuplicatePhoto: true, ipBlacklistHit: true });
    const b = scoreListing({ ...empty, hasDuplicatePhoto: true, ipBlacklistHit: true });
    expect(a).toEqual(b);
  });
});
