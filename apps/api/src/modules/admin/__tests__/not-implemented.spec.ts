import { HttpException, HttpStatus } from '@nestjs/common';
import { describe, expect, it } from 'vitest';

import { notImplemented } from '../not-implemented.js';

describe('notImplemented (B4 stubs)', () => {
  it('throws HttpException with 501', () => {
    expect(() => notImplemented()).toThrow(HttpException);
    try {
      notImplemented();
    } catch (e) {
      const err = e as HttpException;
      expect(err.getStatus()).toBe(HttpStatus.NOT_IMPLEMENTED);
      const body = err.getResponse() as { type: string; status: number; title: string };
      expect(body.type).toBe('urn:avto05:not-implemented');
      expect(body.status).toBe(501);
      expect(body.title).toBe('Not Implemented');
    }
  });
});
