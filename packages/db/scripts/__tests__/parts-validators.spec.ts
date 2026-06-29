// [track-W11] Unit-тесты Zod-схем и хелперов для запчастей.
import { describe, expect, it } from 'vitest';

import {
  normalizePartNumber,
  partNumberSchema,
  partCompatibilitySchema,
  partListingCreateSchema,
  wheelTireSchema,
  validatePartAttributesAgainstSchema,
} from '../../../validators/src/parts.js';

const VALID_ID = 'tdr8qx5b1d3z9wxq2k0v7m1a';

const baseValid = {
  categoryId: VALID_ID,
  title: 'Тормозные колодки передние Brembo P85020',
  description: 'Б/у комплект передних тормозных колодок Brembo для Audi A6 C7. Состояние хорошее.',
  price: '3500.00',
  regionId: VALID_ID,
  cityId: VALID_ID,
  brandId: null,
  modelId: null,
  year: null,
  mileage: null,
  bodyType: null,
  fuelType: null,
  transmission: null,
  drive: null,
  color: null,
  condition: null,
  kind: 'PART' as const,
  partCategorySlug: 'parts/brakes/pads',
  partCondition: 'USED' as const,
  compatibleVehicles: [{ brandId: VALID_ID, modelId: VALID_ID }],
};

describe('normalizePartNumber', () => {
  it('uppercases and removes spaces/dashes', () => {
    expect(normalizePartNumber(' ab-cd 12 ')).toBe('ABCD12');
  });

  it('keeps alphanumeric intact', () => {
    expect(normalizePartNumber('P85020')).toBe('P85020');
  });
});

describe('partNumberSchema', () => {
  it('normalizes and validates valid number', () => {
    expect(partNumberSchema.parse(' p-85020 ')).toBe('P85020');
  });

  it('rejects non-alphanumeric after normalization', () => {
    expect(() => partNumberSchema.parse('P/85020')).toThrow();
  });

  it('rejects too long input', () => {
    expect(() => partNumberSchema.parse('A'.repeat(41))).toThrow();
  });
});

describe('partCompatibilitySchema', () => {
  it('accepts at least one entry with brandId', () => {
    const r = partCompatibilitySchema.safeParse([{ brandId: VALID_ID }]);
    expect(r.success).toBe(true);
  });

  it('rejects empty array', () => {
    const r = partCompatibilitySchema.safeParse([]);
    expect(r.success).toBe(false);
  });

  it('rejects yearFrom > yearTo', () => {
    const r = partCompatibilitySchema.safeParse([
      { brandId: VALID_ID, yearFrom: 2020, yearTo: 2015 },
    ]);
    expect(r.success).toBe(false);
  });
});

describe('partListingCreateSchema', () => {
  it('accepts a valid PART listing', () => {
    const r = partListingCreateSchema.safeParse(baseValid);
    expect(r.success).toBe(true);
  });

  it('rejects when kind is missing/VEHICLE', () => {
    const r = partListingCreateSchema.safeParse({ ...baseValid, kind: 'VEHICLE' });
    expect(r.success).toBe(false);
  });

  it('rejects negative price', () => {
    const r = partListingCreateSchema.safeParse({ ...baseValid, price: '-100.00' });
    expect(r.success).toBe(false);
  });

  it('rejects PART without compatibility entries', () => {
    const r = partListingCreateSchema.safeParse({ ...baseValid, compatibleVehicles: [] });
    expect(r.success).toBe(false);
  });

  it('rejects malformed partCategorySlug', () => {
    const r = partListingCreateSchema.safeParse({
      ...baseValid,
      partCategorySlug: 'cars-used/brakes',
    });
    expect(r.success).toBe(false);
  });

  it('normalizes partNumber on parse', () => {
    const r = partListingCreateSchema.safeParse({ ...baseValid, partNumber: ' p-85020 ' });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.partNumber).toBe('P85020');
  });
});

describe('wheelTireSchema', () => {
  it('accepts valid tire dimensions', () => {
    const r = wheelTireSchema.safeParse({
      diameter: 17,
      width: 225,
      profile: 45,
      season: 'WINTER',
    });
    expect(r.success).toBe(true);
  });

  it('rejects out-of-range diameter', () => {
    expect(wheelTireSchema.safeParse({ diameter: 30, width: 225 }).success).toBe(false);
  });

  it('rejects out-of-range profile', () => {
    expect(
      wheelTireSchema.safeParse({ diameter: 17, width: 225, profile: 99 }).success,
    ).toBe(false);
  });
});

describe('validatePartAttributesAgainstSchema', () => {
  const categorySchema = {
    fields: [
      { name: 'condition', type: 'enum', label: 'Состояние', required: true, enum: 'PartCondition' },
      { name: 'partNumber', type: 'string', label: 'Артикул', maxLength: 10 },
      { name: 'diameter', type: 'number', label: 'R', min: 10, max: 24 },
    ],
  };

  it('accepts valid attributes', () => {
    const r = validatePartAttributesAgainstSchema(
      { condition: 'USED', partNumber: 'ABC123', diameter: 17 },
      categorySchema,
    );
    expect(r.ok).toBe(true);
  });

  it('rejects missing required field', () => {
    const r = validatePartAttributesAgainstSchema({}, categorySchema);
    expect(r.ok).toBe(false);
  });

  it('rejects enum value not in PartCondition', () => {
    const r = validatePartAttributesAgainstSchema(
      { condition: 'BROKEN_BEYOND_REPAIR' },
      categorySchema,
    );
    expect(r.ok).toBe(false);
  });

  it('rejects string exceeding maxLength', () => {
    const r = validatePartAttributesAgainstSchema(
      { condition: 'USED', partNumber: 'A'.repeat(20) },
      categorySchema,
    );
    expect(r.ok).toBe(false);
  });

  it('rejects number out of range', () => {
    const r = validatePartAttributesAgainstSchema(
      { condition: 'USED', diameter: 99 },
      categorySchema,
    );
    expect(r.ok).toBe(false);
  });

  it('returns error for malformed category schema', () => {
    const r = validatePartAttributesAgainstSchema({}, { foo: 'bar' });
    expect(r.ok).toBe(false);
  });
});
