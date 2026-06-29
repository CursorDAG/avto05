
import type { User } from '@avto05/db';
import { AuthMeResponse, type LoginResponse, type UserPrivate } from '@avto05/validators';
import type { z } from 'zod';

type Iso = string;

function iso(value: Date | null | undefined): Iso | null {
  return value ? value.toISOString() : null;
}

export function toUserPrivateDto(user: User): z.infer<typeof UserPrivate> {
  return {
    id: user.id,
    name: user.name,
    avatarUrl: user.avatarUrl,
    rating: user.rating,
    reviewsCount: user.reviewsCount,
    isDealer: user.isDealer,
    region: user.region,
    city: user.city,
    createdAt: user.createdAt.toISOString(),
    email: user.email,
    emailVerifiedAt: iso(user.emailVerifiedAt),
    role: user.role,
    status: user.status,
  };
}

export function toLoginResponseDto(args: {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: User;
}): z.infer<typeof LoginResponse> {
  return {
    accessToken: args.accessToken,
    refreshToken: args.refreshToken,
    expiresIn: args.expiresIn,
    user: toUserPrivateDto(args.user),
  };
}

export function toAuthMeDto(user: User): z.infer<typeof AuthMeResponse> {
  return toUserPrivateDto(user);
}
