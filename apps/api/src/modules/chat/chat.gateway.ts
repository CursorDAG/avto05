import { Inject, Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';

import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';

interface AccessJwtPayload {
  sub: string;
  email: string;
  typ: 'access';
}

interface AuthedSocket extends Socket {
  data: { userId?: string };
}

@Injectable()
@WebSocketGateway({
  cors: { origin: true, credentials: true },
  path: '/ws',
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(ChatGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwt: JwtService,
    @Inject(ENV) private readonly env: AppEnv,
    private readonly prisma: PrismaService,
  ) {}

  async handleConnection(client: AuthedSocket): Promise<void> {
    try {
      const token =
        (client.handshake.auth?.token as string | undefined) ??
        (client.handshake.query?.token as string | undefined);
      if (!token) {
        client.disconnect(true);
        return;
      }
      const payload = await this.jwt.verifyAsync<AccessJwtPayload>(token, {
        secret: this.env.JWT_SECRET,
      });
      if (payload.typ !== 'access') {
        client.disconnect(true);
        return;
      }
      client.data.userId = payload.sub;
      await client.join(`user:${payload.sub}`);
    } catch (err) {
      this.logger.warn({ err: (err as Error).message }, 'WS auth failed');
      client.disconnect(true);
    }
  }

  handleDisconnect(_client: AuthedSocket): void {
    // no-op; rooms cleaned up by socket.io
  }

  @SubscribeMessage('conversation:join')
  async onJoin(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() data: { conversationId: string },
  ): Promise<{ ok: boolean }> {
    const userId = client.data.userId;
    if (!userId || !data?.conversationId) return { ok: false };
    // В комнату уходит полный текст сообщений — пускаем только участников диалога.
    const conversation = await this.prisma.conversation.findFirst({
      where: {
        id: data.conversationId,
        OR: [{ buyerId: userId }, { sellerId: userId }],
      },
      select: { id: true },
    });
    if (!conversation) return { ok: false };
    await client.join(`conversation:${conversation.id}`);
    return { ok: true };
  }

  @SubscribeMessage('conversation:leave')
  async onLeave(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() data: { conversationId: string },
  ): Promise<{ ok: true }> {
    if (!data?.conversationId) return { ok: true };
    await client.leave(`conversation:${data.conversationId}`);
    return { ok: true };
  }

  @SubscribeMessage('typing')
  onTyping(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() data: { conversationId: string; isTyping: boolean },
  ): void {
    if (!client.data.userId || !data?.conversationId) return;
    const room = `conversation:${data.conversationId}`;
    // Членство в комнате проверено в onJoin — чужой диалог сюда не попадёт.
    if (!client.rooms.has(room)) return;
    client.to(room).emit('typing', {
      conversationId: data.conversationId,
      userId: client.data.userId,
      isTyping: !!data.isTyping,
    });
  }

  emitMessageNew(conversationId: string, recipients: string[], payload: unknown): void {
    if (!this.server) return;
    this.server.to(`conversation:${conversationId}`).emit('message:new', payload);
    for (const userId of recipients) {
      this.server.to(`user:${userId}`).emit('message:new', payload);
    }
  }

  emitMessageRead(
    conversationId: string,
    recipients: string[],
    payload: { conversationId: string; readerId: string; readAt: string },
  ): void {
    if (!this.server) return;
    this.server.to(`conversation:${conversationId}`).emit('message:read', payload);
    for (const userId of recipients) {
      this.server.to(`user:${userId}`).emit('message:read', payload);
    }
  }

  emitConversationUpdated(participantIds: string[], payload: unknown): void {
    if (!this.server) return;
    for (const userId of participantIds) {
      this.server.to(`user:${userId}`).emit('conversation:updated', payload);
    }
  }
}
