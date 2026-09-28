import { describe, expect, it, vi } from 'vitest';

import { ChatGateway } from '../chat.gateway.js';

// Тестовые двойники реализуют только используемые методы Socket/Prisma,
// поэтому приводим их через `as unknown as` — как в остальных spec-файлах api.
type GatewayDeps = ConstructorParameters<typeof ChatGateway>;

function buildGateway(conversation: { id: string } | null) {
  const findFirst = vi.fn().mockResolvedValue(conversation);
  const prisma = { conversation: { findFirst } } as unknown as GatewayDeps[2];
  const gateway = new ChatGateway(
    {} as unknown as GatewayDeps[0],
    {} as unknown as GatewayDeps[1],
    prisma,
  );
  return { gateway, findFirst };
}

function buildSocket(userId: string | undefined, rooms: string[] = []) {
  const emit = vi.fn();
  const socket = {
    data: { userId },
    rooms: new Set(rooms),
    join: vi.fn().mockResolvedValue(undefined),
    to: vi.fn().mockReturnValue({ emit }),
  };
  return { socket, emit };
}

type JoinSocket = Parameters<ChatGateway['onJoin']>[0];

describe('ChatGateway — доступ к комнатам диалогов', () => {
  it('участник диалога подписывается на комнату', async () => {
    const { gateway, findFirst } = buildGateway({ id: 'conv-1' });
    const { socket } = buildSocket('user-1');

    const res = await gateway.onJoin(socket as unknown as JoinSocket, { conversationId: 'conv-1' });

    expect(res).toEqual({ ok: true });
    expect(socket.join).toHaveBeenCalledWith('conversation:conv-1');
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: 'conv-1', OR: [{ buyerId: 'user-1' }, { sellerId: 'user-1' }] },
      select: { id: true },
    });
  });

  it('посторонний не попадает в комнату чужого диалога', async () => {
    const { gateway } = buildGateway(null);
    const { socket } = buildSocket('intruder');

    const res = await gateway.onJoin(socket as unknown as JoinSocket, { conversationId: 'conv-1' });

    expect(res).toEqual({ ok: false });
    expect(socket.join).not.toHaveBeenCalled();
  });

  it('неаутентифицированный сокет не ходит в БД', async () => {
    const { gateway, findFirst } = buildGateway({ id: 'conv-1' });
    const { socket } = buildSocket(undefined);

    const res = await gateway.onJoin(socket as unknown as JoinSocket, { conversationId: 'conv-1' });

    expect(res).toEqual({ ok: false });
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('typing рассылается только из комнаты, в которую сокет вошёл', () => {
    const { gateway } = buildGateway(null);
    const outsider = buildSocket('intruder');
    const member = buildSocket('user-1', ['conversation:conv-1']);

    gateway.onTyping(outsider.socket as unknown as JoinSocket, {
      conversationId: 'conv-1',
      isTyping: true,
    });
    gateway.onTyping(member.socket as unknown as JoinSocket, {
      conversationId: 'conv-1',
      isTyping: true,
    });

    expect(outsider.emit).not.toHaveBeenCalled();
    expect(member.socket.to).toHaveBeenCalledWith('conversation:conv-1');
    expect(member.emit).toHaveBeenCalledWith('typing', {
      conversationId: 'conv-1',
      userId: 'user-1',
      isTyping: true,
    });
  });
});
