import type { Redis } from 'ioredis';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AppEnv } from '../../config/env.js';

import { CaptchaService, clientBucket } from './captcha.service.js';

const rendered = vi.hoisted(() => ({ targets: [] as number[] }));

vi.mock('./captcha-puzzle.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./captcha-puzzle.js')>();
  return {
    ...actual,
    renderPuzzle: async () => {
      const puzzle = await actual.renderPuzzle();
      rendered.targets.push(puzzle.targetX);
      return puzzle;
    },
  };
});

interface Entry {
  value: string;
  expiresAt: number | null;
}

interface FakeMulti {
  set(key: string, value: string, ...opts: Array<string | number>): FakeMulti;
  get(key: string): FakeMulti;
  del(key: string): FakeMulti;
  incr(key: string): FakeMulti;
  pttl(key: string): FakeMulti;
  exec(): Promise<Array<[null, unknown]>>;
}

class FakeRedis {
  private readonly store = new Map<string, Entry>();

  keys(): string[] {
    return [...this.store.keys()].filter((key) => this.live(key));
  }

  async set(key: string, value: string, ...opts: Array<string | number>): Promise<'OK' | null> {
    return this.setSync(key, value, opts);
  }

  async del(key: string): Promise<number> {
    return this.delSync(key);
  }

  async pttl(key: string): Promise<number> {
    return this.pttlSync(key);
  }

  multi(): FakeMulti {
    const ops: Array<() => unknown> = [];
    const chain: FakeMulti = {
      set: (key, value, ...opts) => (ops.push(() => this.setSync(key, value, opts)), chain),
      get: (key) => (ops.push(() => this.live(key)?.value ?? null), chain),
      del: (key) => (ops.push(() => this.delSync(key)), chain),
      incr: (key) => (ops.push(() => this.incrSync(key)), chain),
      pttl: (key) => (ops.push(() => this.pttlSync(key)), chain),
      exec: async () => ops.map((op): [null, unknown] => [null, op()]),
    };
    return chain;
  }

  private live(key: string): Entry | undefined {
    const entry = this.store.get(key);
    if (entry && entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    return entry;
  }

  private setSync(key: string, value: string, opts: Array<string | number>): 'OK' | null {
    let ttl: number | null = null;
    let nx = false;
    for (let i = 0; i < opts.length; i++) {
      const opt = String(opts[i]).toUpperCase();
      if (opt === 'PX') ttl = Number(opts[++i]);
      else if (opt === 'EX') ttl = Number(opts[++i]) * 1000;
      else if (opt === 'NX') nx = true;
    }
    if (nx && this.live(key)) return null;
    this.store.set(key, { value, expiresAt: ttl === null ? null : Date.now() + ttl });
    return 'OK';
  }

  private delSync(key: string): number {
    return this.live(key) && this.store.delete(key) ? 1 : 0;
  }

  private incrSync(key: string): number {
    const entry = this.live(key);
    const next = (entry ? Number(entry.value) : 0) + 1;
    this.store.set(key, { value: String(next), expiresAt: entry?.expiresAt ?? null });
    return next;
  }

  private pttlSync(key: string): number {
    const entry = this.live(key);
    if (!entry) return -2;
    return entry.expiresAt === null ? -1 : entry.expiresAt - Date.now();
  }
}

const IP = '203.0.113.10';
const OTHER_IP = '198.51.100.20';

function setup(nodeEnv: AppEnv['NODE_ENV'] = 'test') {
  const redis = new FakeRedis();
  const env = {
    NODE_ENV: nodeEnv,
    AUTH_CAPTCHA_SECRET: 'test-auth-captcha-secret-012345678901234567890',
  } as AppEnv;
  // FakeRedis реализует только то подмножество ioredis, которое использует CaptchaService.
  const service = new CaptchaService(env, redis as unknown as Redis);
  return { service, redis };
}

function later(ms: number): void {
  vi.setSystemTime(Date.now() + ms);
}

function lastTarget(): number {
  const target = rendered.targets.at(-1);
  if (target === undefined) throw new Error('puzzle was not rendered');
  return target;
}

function decode(dataUri: string): Buffer {
  return Buffer.from(dataUri.slice(dataUri.indexOf(',') + 1), 'base64');
}

describe('CaptchaService', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-01T10:00:00Z'));
    rendered.targets.length = 0;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('отдаёт растровые картинки и не раскрывает позицию выреза', async () => {
    const { service, redis } = setup();
    const challenge = await service.issue(IP);

    expect(Object.keys(challenge).sort()).toEqual([
      'background',
      'expiresIn',
      'height',
      'id',
      'piece',
      'pieceWidth',
      'width',
    ]);
    expect(challenge.background.startsWith('data:image/jpeg;base64,')).toBe(true);
    expect(challenge.piece.startsWith('data:image/png;base64,')).toBe(true);

    const background = await sharp(decode(challenge.background)).metadata();
    expect([background.width, background.height]).toEqual([challenge.width, challenge.height]);
    const piece = await sharp(decode(challenge.piece)).metadata();
    expect([piece.width, piece.height, piece.hasAlpha]).toEqual([
      challenge.pieceWidth,
      challenge.height,
      true,
    ]);

    expect(redis.keys().some((key) => key.includes(challenge.id))).toBe(false);
  });

  it('выдаёт одноразовый пропуск за совмещение в пределах допуска', async () => {
    const { service } = setup();
    const challenge = await service.issue(IP);
    later(1500);

    const pass = await service.verify(challenge.id, lastTarget() + 4.5, IP);
    expect(pass.expiresIn).toBe(300);

    await expect(service.assertValid(pass.token)).resolves.toBeUndefined();
    await expect(service.assertValid(pass.token)).rejects.toMatchObject({
      response: { code: 'captcha_invalid' },
    });
  });

  it('даёт на челлендж одну попытку', async () => {
    const { service } = setup();
    const challenge = await service.issue(IP);
    later(1500);

    await expect(service.verify(challenge.id, lastTarget() + 40, IP)).rejects.toMatchObject({
      response: { code: 'captcha_invalid' },
    });
    await expect(service.verify(challenge.id, lastTarget(), IP)).rejects.toMatchObject({
      response: { code: 'captcha_expired' },
    });
  });

  it('отклоняет промах за пределами допуска и слишком быстрый ответ', async () => {
    const { service } = setup();
    const missed = await service.issue(IP);
    later(1500);
    await expect(service.verify(missed.id, lastTarget() + 6, IP)).rejects.toMatchObject({
      response: { code: 'captcha_invalid' },
    });

    const scripted = await service.issue(IP);
    later(100);
    await expect(service.verify(scripted.id, lastTarget(), IP)).rejects.toMatchObject({
      response: { code: 'captcha_invalid' },
    });
  });

  it('челлендж живёт 3 минуты', async () => {
    const { service } = setup();
    const challenge = await service.issue(IP);
    later(3 * 60 * 1000 + 1);

    await expect(service.verify(challenge.id, lastTarget(), IP)).rejects.toMatchObject({
      response: { code: 'captcha_expired' },
    });
  });

  it('после серии ошибок блокирует адрес с растущим временем, не трогая других', async () => {
    const { service } = setup();
    async function fail(): Promise<unknown> {
      const challenge = await service.issue(IP);
      later(1000);
      return service.verify(challenge.id, lastTarget() + 50, IP).catch((error: unknown) => error);
    }

    for (let i = 0; i < 7; i++) {
      expect(await fail()).toMatchObject({ response: { code: 'captcha_invalid' } });
    }
    expect(await fail()).toMatchObject({
      response: { status: 429, code: 'captcha_locked', retryAfter: 60 },
    });
    await expect(service.issue(IP)).rejects.toMatchObject({ response: { code: 'captcha_locked' } });
    await expect(service.issue(OTHER_IP)).resolves.toMatchObject({ width: 320 });

    later(60_001);
    for (let i = 0; i < 7; i++) await fail();
    expect(await fail()).toMatchObject({ response: { code: 'captcha_locked', retryAfter: 120 } });
  });

  it('ограничивает выдачу челленджей с одного адреса', async () => {
    const { service } = setup();
    for (let i = 0; i < 40; i++) await service.issue(IP);

    await expect(service.issue(IP)).rejects.toMatchObject({
      response: { status: 429, code: 'rate_limited' },
    });
  });

  it('принимает dev-токены только в development/test', async () => {
    await expect(setup('test').service.assertValid('dev-token')).resolves.toBeUndefined();
    await expect(setup('production').service.assertValid('dev-token')).rejects.toMatchObject({
      response: { code: 'captcha_invalid' },
    });
    await expect(setup('test').service.assertValid('mobile-skip')).rejects.toMatchObject({
      response: { code: 'captcha_invalid' },
    });
  });
});

describe('clientBucket', () => {
  it('сводит IPv6 к /64 и снимает IPv4-mapped префикс', () => {
    expect(clientBucket('2a00:1450:4010:c05::64')).toBe('2a00:1450:4010:c05::/64');
    expect(clientBucket('2a00:1450:4010:0c05:1111:2222:3333:4444')).toBe('2a00:1450:4010:c05::/64');
    expect(clientBucket('::ffff:10.1.2.3')).toBe('10.1.2.3');
    expect(clientBucket('192.0.2.7')).toBe('192.0.2.7');
    expect(clientBucket('')).toBe('0.0.0.0');
  });
});
