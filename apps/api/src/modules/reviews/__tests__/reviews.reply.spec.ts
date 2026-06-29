import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import type { AuthenticatedUser } from '../../../common/decorators/current-user.decorator.js';
import { ReviewsService } from '../reviews.service.js';

const NOW = new Date('2026-05-06T12:00:00.000Z');

const baseEnv = {
  S3_PUBLIC_BASE_URL: 'https://cdn.avto05.local',
} as unknown as ConstructorParameters<typeof ReviewsService>[0];

interface BuildOpts {
  reviewLookup?:
    | { id: string; targetUserId: string; status: 'PENDING' | 'APPROVED' | 'REJECTED' }
    | null;
}

function buildService(opts: BuildOpts = {}) {
  const reviewFindUnique = vi.fn().mockResolvedValue(
    opts.reviewLookup === undefined
      ? { id: 'r1', targetUserId: 'seller-1', status: 'APPROVED' }
      : opts.reviewLookup,
  );
  const reviewUpdate = vi.fn().mockImplementation(({ data, where }) => ({
    id: where.id,
    authorId: 'buyer-1',
    targetUserId: 'seller-1',
    conversationId: 'conv-1',
    rating: 5,
    text: 'Отличный продавец',
    type: 'BUYER_TO_SELLER',
    status: 'APPROVED',
    reply: data.reply,
    repliedAt: data.repliedAt ?? NOW,
    createdAt: NOW,
    updatedAt: NOW,
    author: { id: 'buyer-1', name: 'Покупатель', avatarUrl: null },
  }));

  const prisma = {
    review: { findUnique: reviewFindUnique, update: reviewUpdate },
  } as unknown as ConstructorParameters<typeof ReviewsService>[1];
  const config = {} as unknown as ConstructorParameters<typeof ReviewsService>[2];
  const queue = {} as unknown as ConstructorParameters<typeof ReviewsService>[3];
  const events = { emit: vi.fn() } as unknown as ConstructorParameters<typeof ReviewsService>[4];

  const service = new ReviewsService(baseEnv, prisma, config, queue, events);
  return { service, reviewFindUnique, reviewUpdate };
}

const ownerUser: AuthenticatedUser = {
  id: 'seller-1',
  role: 'USER',
} as AuthenticatedUser;

const strangerUser: AuthenticatedUser = {
  id: 'random-user',
  role: 'USER',
} as AuthenticatedUser;

const moderatorUser: AuthenticatedUser = {
  id: 'mod-1',
  role: 'MODERATOR',
} as AuthenticatedUser;

describe('ReviewsService.replyTo', () => {
  it('200: владелец-цели может ответить на отзыв', async () => {
    const { service, reviewUpdate } = buildService();
    const result = await service.replyTo(ownerUser, 'r1', { text: 'Спасибо за отзыв!' });
    expect(reviewUpdate).toHaveBeenCalledWith({
      where: { id: 'r1' },
      data: expect.objectContaining({ reply: 'Спасибо за отзыв!' }),
      include: { author: { select: { id: true, name: true, avatarUrl: true } } },
    });
    expect(result.reply).toBe('Спасибо за отзыв!');
    expect(result.repliedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('403: посторонний пытается ответить — отказ', async () => {
    const { service, reviewUpdate } = buildService();
    await expect(
      service.replyTo(strangerUser, 'r1', { text: 'не моё дело' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(reviewUpdate).not.toHaveBeenCalled();
  });

  it('200: модератор может ответить на отзыв чужого продавца', async () => {
    const { service, reviewUpdate } = buildService();
    const result = await service.replyTo(moderatorUser, 'r1', {
      text: 'Системный комментарий администрации',
    });
    expect(reviewUpdate).toHaveBeenCalledTimes(1);
    expect(result.reply).toBe('Системный комментарий администрации');
  });

  it('200: повторный ответ обновляет существующий', async () => {
    const { service, reviewUpdate } = buildService();
    await service.replyTo(ownerUser, 'r1', { text: 'Первый ответ' });
    await service.replyTo(ownerUser, 'r1', { text: 'Обновлённый ответ' });
    expect(reviewUpdate).toHaveBeenCalledTimes(2);
    expect(reviewUpdate).toHaveBeenNthCalledWith(2, {
      where: { id: 'r1' },
      data: expect.objectContaining({ reply: 'Обновлённый ответ' }),
      include: { author: { select: { id: true, name: true, avatarUrl: true } } },
    });
  });

  it('404 для несуществующего отзыва', async () => {
    const { service } = buildService({ reviewLookup: null });
    await expect(
      service.replyTo(ownerUser, 'missing', { text: 'неважно' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('409 при ответе на REJECTED-отзыв', async () => {
    const { service, reviewUpdate } = buildService({
      reviewLookup: { id: 'r1', targetUserId: 'seller-1', status: 'REJECTED' },
    });
    await expect(
      service.replyTo(ownerUser, 'r1', { text: 'не должно пройти' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(reviewUpdate).not.toHaveBeenCalled();
  });
});
