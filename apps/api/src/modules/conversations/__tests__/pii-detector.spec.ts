import { describe, expect, it } from 'vitest';

import { PiiDetectorService } from '../pii-detector.service.js';

describe('PiiDetectorService', () => {
  const svc = new PiiDetectorService();

  it('detects RU phone variants', () => {
    expect(svc.hasPii('Звоните +7 928 555 11 22')).toBe(true);
    expect(svc.hasPii('тел: 8(928)555-11-22')).toBe(true);
    expect(svc.hasPii('+79285551122')).toBe(true);
    expect(svc.hasPii('Cтоит 250 000 рублей')).toBe(false);
  });

  it('detects emails', () => {
    expect(svc.hasPii('пишите user@example.ru')).toBe(true);
    const hits = svc.detect('a@b.co и другой mail+filter@host.io');
    expect(hits.emails.length).toBe(2);
  });

  it('detects telegram handles', () => {
    expect(svc.hasPii('пишите в @ivanov_seller')).toBe(true);
  });

  it('does not flag clean text', () => {
    expect(svc.hasPii('Здравствуйте! Готов обсудить, машина в наличии.')).toBe(false);
  });

  it('returns hits arrays', () => {
    const hits = svc.detect('mail user@x.ru, тел +79280001122, ник @petrov_ru, https://x.ru');
    expect(hits.emails.length).toBe(1);
    expect(hits.phones.length).toBe(1);
    expect(hits.telegramHandles.length).toBe(1);
    expect(hits.urls.length).toBe(1);
  });
});
