import type { User } from '@avto05/db';
import type { UserPrivate } from '@avto05/validators';
import type { z } from 'zod';

import type { AppEnv } from '../../config/env.js';

// User.avatarUrl исторически хранил полный URL; в A5 мы кладём туда S3-ключ
// (формат "users/{userId}/avatar/{ulid}.{ext}"). Чтобы не ломать старые записи,
// determineAvatarUrl различает оба варианта на чтении.
export function resolveAvatarUrl(env: AppEnv, raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) return raw;
  return publicUrlFromKey(env, raw);
}

export function publicUrlFromKey(env: AppEnv, key: string): string {
  const base = env.S3_PUBLIC_BASE_URL || `${env.S3_ENDPOINT}/${env.S3_BUCKET}`;
  return `${base.replace(/\/$/, '')}/${key.replace(/^\/+/, '')}`;
}

export function toUserPrivateDto(env: AppEnv, user: User): z.infer<typeof UserPrivate> {
  return {
    id: user.id,
    name: user.name,
    avatarUrl: resolveAvatarUrl(env, user.avatarUrl),
    rating: user.rating,
    reviewsCount: user.reviewsCount,
    isDealer: user.isDealer,
    region: user.region,
    city: user.city,
    createdAt: user.createdAt.toISOString(),
    email: user.email,
    emailVerifiedAt: user.emailVerifiedAt ? user.emailVerifiedAt.toISOString() : null,
    role: user.role,
    status: user.status,
  };
}
