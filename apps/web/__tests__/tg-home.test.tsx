import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

import { TelegramFeed } from '@/app/(tg)/_components/TelegramFeed';
import { listingsApi } from '@/lib/api/listings';

afterEach(() => {
  vi.restoreAllMocks();
});

beforeEach(() => {
  vi.spyOn(listingsApi, 'list').mockResolvedValue({
    items: [
      {
        id: 'l1',
        shortId: 'abc123',
        title: 'Lada Vesta 2021',
        price: 850000,
        currency: 'RUB',
        year: 2021,
        mileage: 45000,
        bodyType: 'sedan',
        fuelType: 'gasoline',
        transmission: 'manual',
        brandName: 'Lada',
        modelName: 'Vesta',
        cityName: 'Махачкала',
        regionName: 'Дагестан',
        status: 'published',
        publishedAt: '2026-04-01T00:00:00.000Z',
        promotionType: null,
        cover: {
          id: 'p1',
          url: 'https://cdn.example/a.jpg',
          thumbUrl: 'https://cdn.example/a-thumb.jpg',
          width: 800,
          height: 600,
          sortOrder: 0,
          blurredPlateUrl: null,
        },
      },
    ],
    page: { nextCursor: null, limit: 20 },
  } as unknown as Awaited<ReturnType<typeof listingsApi.list>>);
});

describe('TelegramFeed', () => {
  it('renders listings from API', async () => {
    render(<TelegramFeed />);
    expect(await screen.findByText('Lada Vesta 2021')).toBeInTheDocument();
    expect(screen.getByText(/Махачкала/)).toBeInTheDocument();
    await waitFor(() => {
      expect(listingsApi.list).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 20 }),
        expect.any(Object),
      );
    });
  });

  it('shows empty state when API returns no items', async () => {
    vi.spyOn(listingsApi, 'list').mockResolvedValue({
      items: [],
      page: { nextCursor: null, limit: 20 },
    } as unknown as Awaited<ReturnType<typeof listingsApi.list>>);
    render(<TelegramFeed />);
    expect(await screen.findByText(/Пока нет объявлений/)).toBeInTheDocument();
  });
});
