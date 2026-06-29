import { describe, expect, it } from 'vitest';

import { publicUrlFromKey, resolveAvatarUrl } from '../../src/modules/users/users.dto.js';

const baseEnv = {
  S3_ENDPOINT: 'http://localhost:9000',
  S3_BUCKET: 'avto05-media',
  S3_PUBLIC_BASE_URL: undefined,
} as never;

const cdnEnv = {
  S3_ENDPOINT: 'http://localhost:9000',
  S3_BUCKET: 'avto05-media',
  S3_PUBLIC_BASE_URL: 'https://cdn.avto05.ru',
} as never;

describe('users.dto', () => {
  it('publicUrlFromKey: derive из endpoint+bucket если public base пустой', () => {
    const url = publicUrlFromKey(baseEnv, 'users/u1/avatar/abc.jpg');
    expect(url).toBe('http://localhost:9000/avto05-media/users/u1/avatar/abc.jpg');
  });

  it('publicUrlFromKey: использует S3_PUBLIC_BASE_URL если задан', () => {
    const url = publicUrlFromKey(cdnEnv, 'users/u1/avatar/abc.jpg');
    expect(url).toBe('https://cdn.avto05.ru/users/u1/avatar/abc.jpg');
  });

  it('publicUrlFromKey: убирает лишние слэши', () => {
    const env = { ...cdnEnv, S3_PUBLIC_BASE_URL: 'https://cdn.avto05.ru/' } as never;
    const url = publicUrlFromKey(env, '/users/u1/avatar/x.jpg');
    expect(url).toBe('https://cdn.avto05.ru/users/u1/avatar/x.jpg');
  });

  it('resolveAvatarUrl: null/undefined → null', () => {
    expect(resolveAvatarUrl(baseEnv, null)).toBeNull();
    expect(resolveAvatarUrl(baseEnv, undefined)).toBeNull();
    expect(resolveAvatarUrl(baseEnv, '')).toBeNull();
  });

  it('resolveAvatarUrl: legacy полный URL — пропускает как есть', () => {
    expect(resolveAvatarUrl(baseEnv, 'https://other.example/x.jpg')).toBe(
      'https://other.example/x.jpg',
    );
    expect(resolveAvatarUrl(baseEnv, 'http://other.example/x.jpg')).toBe(
      'http://other.example/x.jpg',
    );
  });

  it('resolveAvatarUrl: ключ S3 → public url', () => {
    expect(resolveAvatarUrl(cdnEnv, 'users/u1/avatar/01HZ.jpg')).toBe(
      'https://cdn.avto05.ru/users/u1/avatar/01HZ.jpg',
    );
  });
});
