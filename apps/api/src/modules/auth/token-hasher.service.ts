import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import { Injectable } from '@nestjs/common';

@Injectable()
export class TokenHasher {
  /**
   * Cryptographically random URL-safe token.
   * 32 bytes → 256 bits of entropy → ~43 base64url chars.
   */
  generate(byteLength = 32): string {
    return randomBytes(byteLength).toString('base64url');
  }

  hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  /**
   * Постоянное по времени сравнение, защищает от timing-side-channel при поиске токена.
   */
  equalsHash(token: string, expectedHash: string): boolean {
    const computed = this.hash(token);
    if (computed.length !== expectedHash.length) return false;
    return timingSafeEqual(Buffer.from(computed), Buffer.from(expectedHash));
  }
}
