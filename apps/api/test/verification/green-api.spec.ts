import { afterEach, describe, expect, it, vi } from 'vitest';

import { GreenApiService } from '../../src/modules/verification/green-api.service.js';

interface BuildOpts {
  primary: { status?: number; body?: unknown; throws?: 'timeout' | 'network' };
  backup?: { status?: number; body?: unknown; throws?: 'timeout' | 'network' };
  withBackup?: boolean;
}

function makeEnv(withBackup: boolean): never {
  return {
    GREEN_API_HOST: 'http://wa-mock:3030',
    GREEN_API_INSTANCE_ID: 'p1',
    GREEN_API_TOKEN: 'pt',
    GREEN_API_BACKUP_INSTANCE_ID: withBackup ? 'b1' : '',
    GREEN_API_BACKUP_TOKEN: withBackup ? 'bt' : '',
    GREEN_API_TIMEOUT_MS: 100,
  } as never;
}

function setupFetch(opts: BuildOpts): void {
  let call = 0;
  global.fetch = vi.fn(async () => {
    call += 1;
    const cfg = call === 1 ? opts.primary : (opts.backup ?? opts.primary);
    if (cfg.throws === 'timeout') {
      const err = new Error('aborted');
      err.name = 'AbortError';
      throw err;
    }
    if (cfg.throws === 'network') {
      throw new Error('ECONNREFUSED');
    }
    return new Response(JSON.stringify(cfg.body ?? { idMessage: 'mock-id' }), {
      status: cfg.status ?? 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as never;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GreenApiService', () => {
  it('успех на primary → instanceUsed=primary', async () => {
    setupFetch({ primary: { status: 200, body: { idMessage: 'A1' } } });
    const svc = new GreenApiService(makeEnv(true));
    const r = await svc.send('+79280000000', 'hi');
    expect(r).toEqual({ instanceUsed: 'primary', messageId: 'A1' });
  });

  it('primary 5xx → backup → instanceUsed=backup', async () => {
    setupFetch({ primary: { status: 500 }, backup: { status: 200, body: { idMessage: 'B1' } }, withBackup: true });
    const svc = new GreenApiService(makeEnv(true));
    const r = await svc.send('+79280000000', 'hi');
    expect(r).toEqual({ instanceUsed: 'backup', messageId: 'B1' });
  });

  it('primary timeout → backup', async () => {
    setupFetch({ primary: { throws: 'timeout' }, backup: { status: 200, body: { idMessage: 'B2' } } });
    const svc = new GreenApiService(makeEnv(true));
    const r = await svc.send('+79280000000', 'hi');
    expect(r.instanceUsed).toBe('backup');
  });

  it('primary 4xx (не 429) — НЕ retryable, выбрасывает не пробуя backup', async () => {
    let calls = 0;
    global.fetch = vi.fn(async () => {
      calls += 1;
      return new Response('{}', { status: 400 });
    }) as never;
    const svc = new GreenApiService(makeEnv(true));
    await expect(svc.send('+79280000000', 'hi')).rejects.toThrow(/non-retryable/);
    expect(calls).toBe(1);
  });

  it('primary падает + нет backup → ошибка для caller (caller сделает email-fallback)', async () => {
    setupFetch({ primary: { status: 500 } });
    const svc = new GreenApiService(makeEnv(false));
    await expect(svc.send('+79280000000', 'hi')).rejects.toThrow(/no backup/);
  });

  it('оба instance падают → throw', async () => {
    setupFetch({ primary: { status: 500 }, backup: { status: 503 } });
    const svc = new GreenApiService(makeEnv(true));
    await expect(svc.send('+79280000000', 'hi')).rejects.toThrow();
  });
});
