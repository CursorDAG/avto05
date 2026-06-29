import { describe, expect, it } from 'vitest';

import { canTransition, assertTransition } from '../state-machine.js';

describe('listing state machine', () => {
  it('allows DRAFT -> SUBMITTED', () => {
    expect(canTransition('DRAFT', 'SUBMITTED')).toBe(true);
  });

  it('allows SUBMITTED -> PUBLISHED', () => {
    expect(canTransition('SUBMITTED', 'PUBLISHED')).toBe(true);
  });

  it('allows PUBLISHED -> ARCHIVED, SOLD, EXPIRED', () => {
    expect(canTransition('PUBLISHED', 'ARCHIVED')).toBe(true);
    expect(canTransition('PUBLISHED', 'SOLD')).toBe(true);
    expect(canTransition('PUBLISHED', 'EXPIRED')).toBe(true);
  });

  it('forbids self-loop', () => {
    expect(canTransition('PUBLISHED', 'PUBLISHED')).toBe(false);
  });

  it('forbids illegal transitions', () => {
    expect(canTransition('DRAFT', 'PUBLISHED')).toBe(false);
    expect(canTransition('SOLD', 'PUBLISHED')).toBe(false);
    expect(canTransition('REJECTED', 'PUBLISHED')).toBe(false);
  });

  it('allows EXPIRED -> SUBMITTED (republish flow)', () => {
    expect(canTransition('EXPIRED', 'SUBMITTED')).toBe(true);
  });

  it('allows ARCHIVED -> SUBMITTED (revival)', () => {
    expect(canTransition('ARCHIVED', 'SUBMITTED')).toBe(true);
  });

  it('throws on illegal transition via assertTransition', () => {
    expect(() => assertTransition('SOLD', 'PUBLISHED')).toThrowError(/Illegal/);
  });

  it('does not throw on legal transition via assertTransition', () => {
    expect(() => assertTransition('DRAFT', 'SUBMITTED')).not.toThrow();
  });
});
