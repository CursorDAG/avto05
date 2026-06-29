import { describe, expect, it, vi } from 'vitest';

import type { AppEnv } from '../../../config/env.js';
import { ConversationsService } from '../conversations.service.js';
import { PiiDetectorService } from '../pii-detector.service.js';

interface PrismaStub {
  conversation: {
    findUnique: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  message: {
    count: ReturnType<typeof vi.fn>;
    findFirst: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
  };
  $transaction: ReturnType<typeof vi.fn>;
}

interface RedisStub {
  get: ReturnType<typeof vi.fn>;
  set: ReturnType<typeof vi.fn>;
}

interface GatewayStub {
  emitMessageNew: ReturnType<typeof vi.fn>;
  emitMessageRead: ReturnType<typeof vi.fn>;
  emitConversationUpdated: ReturnType<typeof vi.fn>;
}

function buildService(opts: {
  conv: { id: string; buyerId: string; sellerId: string; closedAt?: Date | null };
  totalByAuthor: number;
  lastReply: Date | null;
  sinceLastReply: number;
  redisDup?: string | null;
  envLimit?: number;
}): {
  service: ConversationsService;
  prisma: PrismaStub;
  redis: RedisStub;
  gateway: GatewayStub;
  events: { emit: ReturnType<typeof vi.fn> };
} {
  const prisma: PrismaStub = {
    conversation: {
      findUnique: vi.fn().mockResolvedValue({ ...opts.conv, closedAt: opts.conv.closedAt ?? null }),
      update: vi.fn().mockResolvedValue(undefined),
    },
    message: {
      count: vi
        .fn()
        .mockResolvedValueOnce(opts.totalByAuthor)
        .mockResolvedValueOnce(opts.sinceLastReply),
      findFirst: vi
        .fn()
        .mockResolvedValue(opts.lastReply ? { createdAt: opts.lastReply } : null),
      create: vi.fn().mockResolvedValue({
        id: 'msg-new',
        conversationId: opts.conv.id,
        authorId: 'u1',
        body: 'hi',
        attachmentUrls: [],
        systemType: null,
        flaggedPii: false,
        readAt: null,
        createdAt: new Date('2026-05-01T00:00:00Z'),
      }),
    },
    $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        message: {
          create: prismaCreateRef.fn,
        },
        conversation: {
          update: vi.fn().mockResolvedValue(undefined),
        },
      }),
    ),
  };

  const prismaCreateRef = {
    fn: vi.fn().mockResolvedValue({
      id: 'msg-new',
      conversationId: opts.conv.id,
      authorId: 'u1',
      body: 'hi',
      attachmentUrls: [],
      systemType: null,
      flaggedPii: false,
      readAt: null,
      createdAt: new Date('2026-05-01T00:00:00Z'),
    }),
  };

  const redis: RedisStub = {
    get: vi.fn().mockResolvedValue(opts.redisDup ?? null),
    set: vi.fn().mockResolvedValue('OK'),
  };

  const gateway: GatewayStub = {
    emitMessageNew: vi.fn(),
    emitMessageRead: vi.fn(),
    emitConversationUpdated: vi.fn(),
  };

  const env = {
    CHAT_MESSAGES_BEFORE_REPLY: opts.envLimit ?? 3,
    CHAT_IDEMPOTENCY_TTL_SECONDS: 600,
  } as unknown as AppEnv;

  const events = { emit: vi.fn() };

  const service = new ConversationsService(
    prisma as never,
    new PiiDetectorService(),
    gateway as never,
    events as never,
    redis as never,
    env,
  );

  return { service, prisma, redis, gateway, events };
}

describe('ConversationsService.sendMessage — лимит до ответа', () => {
  it('первое сообщение проходит без проверки лимита', async () => {
    const { service } = buildService({
      conv: { id: 'c1', buyerId: 'u1', sellerId: 'u2' },
      totalByAuthor: 0,
      lastReply: null,
      sinceLastReply: 0,
    });
    await expect(
      service.sendMessage('u1', 'c1', { body: 'hello' }),
    ).resolves.toMatchObject({ id: 'msg-new' });
  });

  it('после трёх безответных сообщений отправка блокируется (429)', async () => {
    const { service } = buildService({
      conv: { id: 'c1', buyerId: 'u1', sellerId: 'u2' },
      totalByAuthor: 5,
      lastReply: new Date('2026-04-30T00:00:00Z'),
      sinceLastReply: 3,
      envLimit: 3,
    });
    await expect(
      service.sendMessage('u1', 'c1', { body: 'ping 4' }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ status: 429 }),
    });
  });

  it('два безответных сообщения — третье ещё разрешено', async () => {
    const { service } = buildService({
      conv: { id: 'c1', buyerId: 'u1', sellerId: 'u2' },
      totalByAuthor: 5,
      lastReply: new Date('2026-04-30T00:00:00Z'),
      sinceLastReply: 2,
      envLimit: 3,
    });
    await expect(
      service.sendMessage('u1', 'c1', { body: 'ok' }),
    ).resolves.toMatchObject({ id: 'msg-new' });
  });

  it('повтор отправки с тем же clientMessageId возвращает кэш', async () => {
    const { service, prisma } = buildService({
      conv: { id: 'c1', buyerId: 'u1', sellerId: 'u2' },
      totalByAuthor: 0,
      lastReply: null,
      sinceLastReply: 0,
      redisDup: 'msg-existing',
    });
    (prisma as unknown as {
      message: { findUnique: ReturnType<typeof vi.fn> };
    }).message.findUnique = vi.fn().mockResolvedValue({
      id: 'msg-existing',
      conversationId: 'c1',
      authorId: 'u1',
      body: 'hi',
      attachmentUrls: [],
      systemType: null,
      flaggedPii: false,
      readAt: null,
      createdAt: new Date('2026-05-01T00:00:00Z'),
    });
    const dto = await service.sendMessage('u1', 'c1', {
      body: 'hi',
      clientMessageId: 'cm-1',
    });
    expect(dto.id).toBe('msg-existing');
  });
});
