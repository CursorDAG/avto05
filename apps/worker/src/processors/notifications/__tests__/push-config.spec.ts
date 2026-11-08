// Контракт env для Web Push: API отдаёт клиенту публичный ключ, worker шлёт
// push. Оба должны читать одни и те же имена (канонические + legacy).

import { describe, expect, it } from 'vitest';

import { notificationsConfigFromEnv, vapidConfigFromEnv } from '../index.js';

const DEFAULT_SUBJECT = 'mailto:avto05@3k.su';

describe('vapidConfigFromEnv', () => {
  it('читает канонические VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT', () => {
    expect(
      vapidConfigFromEnv({
        VAPID_PUBLIC_KEY: 'public-key',
        VAPID_PRIVATE_KEY: 'private-key',
        VAPID_SUBJECT: 'https://avto05.ru/contacts',
      }),
    ).toEqual({
      publicKey: 'public-key',
      privateKey: 'private-key',
      subject: 'https://avto05.ru/contacts',
    });
  });

  it('без VAPID_SUBJECT подставляет mailto:avto05@3k.su', () => {
    const cfg = vapidConfigFromEnv({ VAPID_PUBLIC_KEY: 'pub', VAPID_PRIVATE_KEY: 'priv' });
    expect(cfg?.subject).toBe(DEFAULT_SUBJECT);
  });

  it('поддерживает legacy WEB_PUSH_VAPID_PUBLIC / WEB_PUSH_VAPID_PRIVATE', () => {
    expect(
      vapidConfigFromEnv({
        WEB_PUSH_VAPID_PUBLIC: 'legacy-pub',
        WEB_PUSH_VAPID_PRIVATE: 'legacy-priv',
      }),
    ).toEqual({
      publicKey: 'legacy-pub',
      privateKey: 'legacy-priv',
      subject: DEFAULT_SUBJECT,
    });
  });

  it('канонические имена приоритетнее legacy', () => {
    const cfg = vapidConfigFromEnv({
      VAPID_PUBLIC_KEY: 'new-pub',
      VAPID_PRIVATE_KEY: 'new-priv',
      WEB_PUSH_VAPID_PUBLIC: 'legacy-pub',
      WEB_PUSH_VAPID_PRIVATE: 'legacy-priv',
    });
    expect(cfg).toMatchObject({ publicKey: 'new-pub', privateKey: 'new-priv' });
  });

  it('неполная или пустая пара ключей → null (канал выключен)', () => {
    expect(vapidConfigFromEnv({})).toBeNull();
    expect(vapidConfigFromEnv({ VAPID_PUBLIC_KEY: 'pub' })).toBeNull();
    expect(vapidConfigFromEnv({ VAPID_PUBLIC_KEY: '  ', VAPID_PRIVATE_KEY: '  ' })).toBeNull();
  });
});

describe('notificationsConfigFromEnv: проброс VAPID в runtime', () => {
  it('кладёт vapid в конфиг, который получает push worker', () => {
    const cfg = notificationsConfigFromEnv({
      VAPID_PUBLIC_KEY: 'pub',
      VAPID_PRIVATE_KEY: 'priv',
    });
    expect(cfg.vapid).toEqual({
      publicKey: 'pub',
      privateKey: 'priv',
      subject: DEFAULT_SUBJECT,
    });
  });

  it('без ключей vapid = null', () => {
    expect(notificationsConfigFromEnv({}).vapid).toBeNull();
  });
});
