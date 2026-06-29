// [track-K] ListingScoringService: чистая функция scoreListing(signals)
// возвращает score 0..100 + список сработавших сигналов.
// Веса намеренно округлены, проверяются юнит-тестами на детерминированность.

export interface ScoringSignals {
  newUserUnder24h: boolean;
  hasDuplicatePhoto: boolean;
  duplicatePhotoMatchCount: number;
  hasDuplicateText: boolean;
  duplicateTextHamming: number | null;
  ipBlacklistHit: boolean;
  phoneBlacklistHit: boolean;
  emailBlacklistHit: boolean;
  multiAccountFingerprint: boolean;
  multiAccountUsersCount: number;
  contactSharedMessages: number;
}

export interface ScoringResult {
  score: number;
  signals: Array<{ code: string; weight: number; detail?: Record<string, unknown> }>;
}

export const SIGNAL_WEIGHTS = {
  NEW_USER_UNDER_24H: 15,
  DUPLICATE_PHOTO: 35,
  DUPLICATE_TEXT: 25,
  BLACKLIST_HIT: 50,
  MULTI_ACCOUNT_FP: 30,
  CONTACT_SHARED_HISTORY: 10,
} as const;

export function scoreListing(s: ScoringSignals): ScoringResult {
  const signals: ScoringResult['signals'] = [];
  let score = 0;

  if (s.newUserUnder24h) {
    score += SIGNAL_WEIGHTS.NEW_USER_UNDER_24H;
    signals.push({ code: 'NEW_USER_UNDER_24H', weight: SIGNAL_WEIGHTS.NEW_USER_UNDER_24H });
  }
  if (s.hasDuplicatePhoto) {
    score += SIGNAL_WEIGHTS.DUPLICATE_PHOTO;
    signals.push({
      code: 'DUPLICATE_PHOTO',
      weight: SIGNAL_WEIGHTS.DUPLICATE_PHOTO,
      detail: { matchCount: s.duplicatePhotoMatchCount },
    });
  }
  if (s.hasDuplicateText) {
    score += SIGNAL_WEIGHTS.DUPLICATE_TEXT;
    signals.push({
      code: 'DUPLICATE_TEXT',
      weight: SIGNAL_WEIGHTS.DUPLICATE_TEXT,
      detail: { hamming: s.duplicateTextHamming },
    });
  }
  if (s.ipBlacklistHit || s.phoneBlacklistHit || s.emailBlacklistHit) {
    score += SIGNAL_WEIGHTS.BLACKLIST_HIT;
    signals.push({
      code: 'BLACKLIST_HIT',
      weight: SIGNAL_WEIGHTS.BLACKLIST_HIT,
      detail: {
        ip: s.ipBlacklistHit,
        phone: s.phoneBlacklistHit,
        email: s.emailBlacklistHit,
      },
    });
  }
  if (s.multiAccountFingerprint) {
    score += SIGNAL_WEIGHTS.MULTI_ACCOUNT_FP;
    signals.push({
      code: 'MULTI_ACCOUNT_FP',
      weight: SIGNAL_WEIGHTS.MULTI_ACCOUNT_FP,
      detail: { otherUsers: s.multiAccountUsersCount },
    });
  }
  if (s.contactSharedMessages >= 3) {
    score += SIGNAL_WEIGHTS.CONTACT_SHARED_HISTORY;
    signals.push({
      code: 'CONTACT_SHARED_HISTORY',
      weight: SIGNAL_WEIGHTS.CONTACT_SHARED_HISTORY,
      detail: { count: s.contactSharedMessages },
    });
  }

  return { score: Math.min(100, score), signals };
}
