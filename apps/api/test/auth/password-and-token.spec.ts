import { describe, expect, it } from 'vitest';

import { PasswordService } from '../../src/modules/auth/password.service.js';
import { TokenHasher } from '../../src/modules/auth/token-hasher.service.js';

describe('TokenHasher', () => {
  const hasher = new TokenHasher();

  it('генерирует разные токены каждый раз', () => {
    const a = hasher.generate();
    const b = hasher.generate();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(40);
  });

  it('хеширует детерминированно', () => {
    const token = hasher.generate();
    expect(hasher.hash(token)).toBe(hasher.hash(token));
  });

  it('equalsHash сравнивает в постоянное время и распознаёт mismatch', () => {
    const token = hasher.generate();
    const hash = hasher.hash(token);
    expect(hasher.equalsHash(token, hash)).toBe(true);
    expect(hasher.equalsHash('intruder', hash)).toBe(false);
  });
});

describe('PasswordService (Argon2id)', () => {
  const service = new PasswordService();

  it('хеширует пароль и проверяет его', async () => {
    const hash = await service.hash('correct horse battery staple');
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(await service.verify(hash, 'correct horse battery staple')).toBe(true);
    expect(await service.verify(hash, 'wrong-password')).toBe(false);
  });

  it('verify не падает на мусорном hash', async () => {
    expect(await service.verify('not-a-valid-argon-hash', 'whatever')).toBe(false);
  });

  it('needsRehash false для свежего hash', async () => {
    const hash = await service.hash('whatever-fits-8-chars');
    expect(service.needsRehash(hash)).toBe(false);
  });
}, { timeout: 15_000 });
