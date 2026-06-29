// [track-W14] Unit-тесты Zod-схем dealer profile.
import { describe, expect, it } from 'vitest';

import {
  dealerListQuerySchema,
  dealerProfileUpdateSchema,
  dealerTypeSelfAssignable,
} from '../../../validators/src/dealer.js';

const VALID_CUID = 'tdr8qx5b1d3z9wxq2k0v7m1a';

describe('dealerProfileUpdateSchema', () => {
  it('принимает self-assignable типы', () => {
    for (const t of ['DEALERSHIP', 'DISMANTLING', 'PARTS_SHOP'] as const) {
      const r = dealerProfileUpdateSchema.safeParse({ type: t });
      expect(r.success).toBe(true);
    }
  });

  it('отклоняет SERVICE_STATION (V2-only)', () => {
    const r = dealerProfileUpdateSchema.safeParse({ type: 'SERVICE_STATION' });
    expect(r.success).toBe(false);
  });

  it('отклоняет неизвестный тип', () => {
    const r = dealerProfileUpdateSchema.safeParse({ type: 'JUNKYARD' });
    expect(r.success).toBe(false);
  });

  it('требует поле type', () => {
    const r = dealerProfileUpdateSchema.safeParse({});
    expect(r.success).toBe(false);
  });
});

describe('dealerTypeSelfAssignable', () => {
  it('содержит ровно три варианта', () => {
    expect(dealerTypeSelfAssignable.options).toEqual([
      'DEALERSHIP',
      'DISMANTLING',
      'PARTS_SHOP',
    ]);
  });
});

describe('dealerListQuerySchema', () => {
  it('пустой query валиден', () => {
    const r = dealerListQuerySchema.safeParse({});
    expect(r.success).toBe(true);
  });

  it('принимает type=DISMANTLING + regionId', () => {
    const r = dealerListQuerySchema.safeParse({ type: 'DISMANTLING', regionId: VALID_CUID });
    expect(r.success).toBe(true);
  });

  it('limit как строка приводится к числу', () => {
    const r = dealerListQuerySchema.safeParse({ limit: '20' });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.limit).toBe(20);
  });

  it('limit > 100 отклоняется', () => {
    const r = dealerListQuerySchema.safeParse({ limit: 200 });
    expect(r.success).toBe(false);
  });

  it('limit < 1 отклоняется', () => {
    const r = dealerListQuerySchema.safeParse({ limit: 0 });
    expect(r.success).toBe(false);
  });

  it('SERVICE_STATION в фильтре разрешён (admin может)', () => {
    const r = dealerListQuerySchema.safeParse({ type: 'SERVICE_STATION' });
    expect(r.success).toBe(true);
  });
});
