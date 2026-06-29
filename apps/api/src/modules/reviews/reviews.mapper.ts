import type { Review, User } from '@avto05/db';
import type { ReviewDto as ReviewDtoSchema } from '@avto05/validators';
import type { z } from 'zod';

import type { AppEnv } from '../../config/env.js';
import { resolveAvatarUrl } from '../users/users.dto.js';

export type ReviewWithAuthor = Review & {
  author: Pick<User, 'id' | 'name' | 'avatarUrl'>;
};

export function mapReviewToDto(
  env: AppEnv,
  row: ReviewWithAuthor,
): z.infer<typeof ReviewDtoSchema> {
  return {
    id: row.id,
    authorId: row.authorId,
    authorName: row.author.name,
    authorAvatarUrl: resolveAvatarUrl(env, row.author.avatarUrl),
    targetUserId: row.targetUserId,
    conversationId: row.conversationId,
    rating: row.rating,
    text: row.text,
    type: row.type,
    status: row.status,
    reply: row.reply,
    repliedAt: row.repliedAt ? row.repliedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}
