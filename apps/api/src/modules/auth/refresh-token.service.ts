import { randomUUID } from 'node:crypto';

import { Prisma } from '@avto05/db';
import { Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Redis } from 'ioredis';


import { REDIS } from '../../common/redis/redis.module.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';

import { TokenHasher } from './token-hasher.service.js';

interface RefreshPayload {
  sub: string;
  jti: string;
  typ: 'refresh';
}

export interface IssuedRefresh {
  token: string;
  jti: string;
  expiresAt: Date;
}

export interface RefreshContext {
  ip: string;
  userAgent: string;
  deviceId: string;
}

const REUSE_PREFIX = 'auth:rt:reused:';

function ttlMs(ttl: string): number {
  const m = /^(\d+)(s|m|h|d)$/.exec(ttl);
  if (!m) throw new Error(`Bad TTL: ${ttl}`);
  const n = Number(m[1]);
  const unit = m[2];
  const factor =
    unit === 's' ? 1000 : unit === 'm' ? 60_000 : unit === 'h' ? 3_600_000 : 86_400_000;
  return n * factor;
}

@Injectable()
export class RefreshTokenService {
  private readonly logger = new Logger(RefreshTokenService.name);

  constructor(
    @Inject(ENV) private readonly env: AppEnv,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly prisma: PrismaService,
    private readonly hasher: TokenHasher,
    private readonly jwt: JwtService,
  ) {}

  static newDeviceId(): string {
    return randomUUID();
  }

  async issue(userId: string, ctx: RefreshContext, rotatedFromId?: string): Promise<IssuedRefresh> {
    return await this.prisma.$transaction((tx) =>
      this.issueWithinTransaction(tx, userId, ctx, rotatedFromId ?? null),
    );
  }

  async rotate(rawToken: string, ctx: RefreshContext): Promise<IssuedRefresh & { userId: string }> {
    const payload = await this.verify(rawToken);
    const stored = await this.prisma.refreshToken.findUnique({ where: { id: payload.jti } });
    if (!stored) {
      throw new UnauthorizedException('Refresh token not recognised.');
    }
    if (stored.userId !== payload.sub) {
      await this.revokeAllForUser(stored.userId, 'subject-mismatch');
      throw new UnauthorizedException('Refresh token mismatched user.');
    }
    if (stored.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException('Refresh token expired.');
    }
    if (!this.hasher.equalsHash(rawToken, stored.tokenHash)) {
      await this.revokeAllForUser(stored.userId, 'token-hash-mismatch');
      throw new UnauthorizedException('Refresh token mismatch.');
    }
    if (stored.revokedAt) {
      this.logger.warn(`refresh reuse detected userId=${stored.userId} jti=${stored.id}`);
      const reuseTtl = Math.floor(ttlMs(this.env.JWT_REFRESH_TTL) / 1000) + 60;
      await this.redis.set(`${REUSE_PREFIX}${stored.id}`, '1', 'EX', reuseTtl);
      await this.revokeAllForUser(stored.userId, 'reuse-detected');
      throw new UnauthorizedException('Refresh token has already been used.');
    }

    return await this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.update({
        where: { id: stored.id },
        data: { revokedAt: new Date() },
      });
      const issued = await this.issueWithinTransaction(tx, stored.userId, ctx, stored.id);
      return { ...issued, userId: stored.userId };
    });
  }

  async revoke(rawToken: string): Promise<void> {
    let payload: RefreshPayload;
    try {
      payload = await this.verify(rawToken);
    } catch {
      return;
    }
    await this.prisma.refreshToken.updateMany({
      where: { id: payload.jti, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllForUser(userId: string, reason: string): Promise<void> {
    this.logger.warn(`revoking all sessions userId=${userId} reason=${reason}`);
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async verify(rawToken: string): Promise<RefreshPayload> {
    try {
      const payload = await this.jwt.verifyAsync<RefreshPayload>(rawToken, {
        secret: this.env.JWT_REFRESH_SECRET,
      });
      if (payload.typ !== 'refresh' || !payload.jti) {
        throw new Error('bad-payload');
      }
      return payload;
    } catch {
      throw new UnauthorizedException('Invalid refresh token.');
    }
  }

  private async issueWithinTransaction(
    tx: Prisma.TransactionClient,
    userId: string,
    ctx: RefreshContext,
    rotatedFromId: string | null,
  ): Promise<IssuedRefresh> {
    const expiresAt = new Date(Date.now() + ttlMs(this.env.JWT_REFRESH_TTL));
    const created = await tx.refreshToken.create({
      data: {
        userId,
        tokenHash: `pending:${randomUUID()}`,
        deviceId: ctx.deviceId,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        expiresAt,
        rotatedFromId,
      },
      select: { id: true },
    });
    const token = await this.jwt.signAsync(
      { sub: userId, jti: created.id, typ: 'refresh' } satisfies RefreshPayload,
      {
        secret: this.env.JWT_REFRESH_SECRET,
        expiresIn: this.env.JWT_REFRESH_TTL as `${number}${'s' | 'm' | 'h' | 'd'}`,
      },
    );
    await tx.refreshToken.update({
      where: { id: created.id },
      data: { tokenHash: this.hasher.hash(token) },
    });
    return { token, jti: created.id, expiresAt };
  }
}
