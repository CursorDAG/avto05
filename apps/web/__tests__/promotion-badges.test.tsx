import { render, screen } from '@testing-library/react';
import type { ListingListItem } from '@avto05/types';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/image', () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => {
    const {
      src,
      alt,
      fill: _fill,
      sizes: _sizes,
      priority: _priority,
      unoptimized: _un,
      ...rest
    } = props as {
      src: string;
      alt: string;
      fill?: boolean;
      sizes?: string;
      priority?: boolean;
      unoptimized?: boolean;
    };
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    return <img src={src} alt={alt} {...(rest as Record<string, unknown>)} />;
  },
}));

vi.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { HomeListingCard } from '@/app/_components/HomeListingCard';
import { PromotionBadges } from '@/components/listing/PromotionBadges';
import { getActivePromotionBadges } from '@/lib/promotions';

const DAY_MS = 24 * 60 * 60 * 1000;
const FUTURE_TOP = new Date(Date.now() + 3 * DAY_MS).toISOString();
const FUTURE_URGENT = new Date(Date.now() + 1 * DAY_MS).toISOString();
const EXPIRED = new Date(Date.now() - 60 * 1000).toISOString();

const baseItem: ListingListItem = {
  id: 'l1',
  shortId: 'abc123',
  title: 'Lada Vesta 2021',
  price: '850000.00',
  currency: 'RUB',
  year: 2021,
  mileage: 45000,
  bodyType: 'SEDAN',
  fuelType: 'PETROL',
  transmission: 'MANUAL',
  brandName: 'Lada',
  modelName: 'Vesta',
  cityName: 'Махачкала',
  regionName: 'Дагестан',
  status: 'PUBLISHED',
  publishedAt: '2026-04-01T00:00:00.000Z',
  promotions: [],
  customsCleared: true,
  vehicleAccounting: 'RU',
  cover: null,
};

describe('getActivePromotionBadges', () => {
  it('returns both independent promotions and filters expired ones', () => {
    const badges = getActivePromotionBadges([
      { type: 'TOP', until: FUTURE_TOP },
      { type: 'URGENT', until: FUTURE_URGENT },
      { type: 'PREMIUM', until: EXPIRED },
    ]);

    expect(badges.topUntil).toBe(FUTURE_TOP);
    expect(badges.urgentUntil).toBe(FUTURE_URGENT);
    expect(badges.active.map((promotion) => promotion.type)).toEqual(['URGENT', 'TOP']);
  });

  it('ignores promotions that expired while the response was cached', () => {
    const badges = getActivePromotionBadges([{ type: 'TOP', until: EXPIRED }]);
    expect(badges.topUntil).toBeNull();
    expect(badges.urgentUntil).toBeNull();
    expect(badges.active).toEqual([]);
  });
});

describe('PromotionBadges', () => {
  it('renders «Срочно» and «ТОП» at the same time', () => {
    render(<PromotionBadges topUntil={FUTURE_TOP} urgentUntil={FUTURE_URGENT} withTimer={false} />);
    expect(screen.getByText('Срочно')).toBeInTheDocument();
    expect(screen.getByText('ТОП')).toBeInTheDocument();
  });

  it('renders nothing without active promotions', () => {
    const { container } = render(<PromotionBadges topUntil={null} urgentUntil={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('HomeListingCard promotions', () => {
  it('shows both badges and stylises the card as urgent when both are active', () => {
    render(
      <HomeListingCard
        item={{
          ...baseItem,
          promotions: [
            { type: 'TOP', until: FUTURE_TOP },
            { type: 'URGENT', until: FUTURE_URGENT },
          ],
        }}
      />,
    );

    expect(screen.getByText('ТОП')).toBeInTheDocument();
    expect(screen.getByText('Срочно')).toBeInTheDocument();

    const card = screen.getByRole('link');
    expect(card).toHaveAttribute('data-promotion', 'urgent');
    expect(card.className).toContain('promo-urgent');
    expect(card.className).not.toContain('promo-top');
  });

  it('does not show stale promotions that have already expired', () => {
    render(
      <HomeListingCard item={{ ...baseItem, promotions: [{ type: 'URGENT', until: EXPIRED }] }} />,
    );

    expect(screen.queryByText('Срочно')).not.toBeInTheDocument();
    expect(screen.queryByText('ТОП')).not.toBeInTheDocument();
    expect(screen.getByRole('link')).not.toHaveAttribute('data-promotion');
  });
});
