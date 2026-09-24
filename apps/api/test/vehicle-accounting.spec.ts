import { describe, expect, it } from 'vitest';

import { CreateListingRequest, ListingFilters } from '@avto05/validators';

describe('vehicle accounting contract', () => {
  it('accepts all supported accounting types', () => {
    for (const vehicleAccounting of ['RU', 'KG_GTD', 'KG_TPO', 'KG_QUOTA'] as const) {
      const parsed = CreateListingRequest.safeParse({
        categoryId: 'cat-1',
        title: 'Toyota Camry 2020',
        vehicleAccounting,
      });
      expect(parsed.success).toBe(true);
    }
  });

  it('preserves explicit accounting filters', () => {
    const parsed = ListingFilters.parse({
      vehicleAccounting: ['KG_GTD', 'KG_TPO'],
      limit: '20',
    });
    expect(parsed.vehicleAccounting).toEqual(['KG_GTD', 'KG_TPO']);
  });

  it('keeps legacy customsCleared=false clients compatible', () => {
    const parsed = CreateListingRequest.parse({
      categoryId: 'cat-1',
      title: 'Toyota Camry 2020',
      customsCleared: false,
    });
    expect(parsed.customsCleared).toBe(false);
    expect(parsed.vehicleAccounting).toBe('RU');
  });
});
