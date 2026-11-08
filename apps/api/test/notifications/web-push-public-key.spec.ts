// [track-H] Контракт публичного ключа Web Push: клиент получает ключ для
// pushManager.subscribe({ applicationServerKey }). Канонические VAPID_* имена
// приоритетнее legacy WEB_PUSH_VAPID_*.

import { describe, expect, it } from 'vitest';

import { NotificationsController } from '../../src/modules/notifications/notifications.controller.js';

function makeController(env: {
  VAPID_PUBLIC_KEY?: string;
  WEB_PUSH_VAPID_PUBLIC?: string;
}): NotificationsController {
  // DI-зависимости этому методу не нужны: проверяем только чтение env.
  return new NotificationsController({} as never, env as never);
}

describe('GET /notifications/web-push/public-key', () => {
  it('отдаёт VAPID_PUBLIC_KEY', () => {
    expect(makeController({ VAPID_PUBLIC_KEY: 'new-public-key' }).webPushPublicKey()).toEqual({
      key: 'new-public-key',
    });
  });

  it('fallback на legacy WEB_PUSH_VAPID_PUBLIC', () => {
    expect(
      makeController({
        VAPID_PUBLIC_KEY: '',
        WEB_PUSH_VAPID_PUBLIC: 'legacy-key',
      }).webPushPublicKey(),
    ).toEqual({ key: 'legacy-key' });
  });

  it('каноническое имя приоритетнее legacy', () => {
    expect(
      makeController({
        VAPID_PUBLIC_KEY: 'new',
        WEB_PUSH_VAPID_PUBLIC: 'legacy',
      }).webPushPublicKey(),
    ).toEqual({ key: 'new' });
  });

  it('обрезает пробелы/переводы строк вокруг ключа', () => {
    expect(makeController({ VAPID_PUBLIC_KEY: '  new-public-key\n' }).webPushPublicKey()).toEqual({
      key: 'new-public-key',
    });
  });

  it('без ключей отдаёт пустую строку (клиент покажет «Web Push не настроен»)', () => {
    expect(makeController({}).webPushPublicKey()).toEqual({ key: '' });
  });
});
