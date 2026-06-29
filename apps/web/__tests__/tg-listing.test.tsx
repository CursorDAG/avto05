import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/image', () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => {
    const { src, alt, fill: _fill, sizes: _sizes, priority: _priority, unoptimized: _un, ...rest } =
      props as {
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

const pushMock = vi.fn();
const backMock = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: pushMock,
    back: backMock,
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

import { TelegramListingView } from '@/app/(tg)/_components/TelegramListingView';
import { listingsApi } from '@/lib/api/listings';

afterEach(() => {
  vi.restoreAllMocks();
  delete (window as { Telegram?: unknown }).Telegram;
});

beforeEach(() => {
  vi.spyOn(listingsApi, 'get').mockResolvedValue({
    id: 'l1',
    shortId: 'abc123',
    authorId: 'u1',
    categoryId: 'c1',
    title: 'Toyota Camry 2019',
    description: 'Отличное состояние, один владелец.',
    price: 1850000,
    currency: 'RUB',
    isNegotiable: true,
    isExchange: false,
    brandId: 'b1',
    modelId: 'm1',
    brandName: 'Toyota',
    modelName: 'Camry',
    year: 2019,
    mileage: 72000,
    bodyType: 'sedan',
    fuelType: 'gasoline',
    transmission: 'automatic',
    drive: 'fwd',
    color: 'чёрный',
    customsCleared: true,
    condition: 'used',
    regionId: 'r1',
    cityId: 'c1',
    regionName: 'Дагестан',
    cityName: 'Махачкала',
    status: 'published',
    publishedAt: '2026-04-10T12:00:00.000Z',
    expiresAt: null,
    rejectReason: null,
    viewsCount: 120,
    favoritesCount: 5,
    contactsCount: 2,
    promotionType: null,
    promotedUntil: null,
    photos: [
      {
        id: 'p1',
        url: 'https://cdn.example/a.jpg',
        thumbUrl: 'https://cdn.example/a-thumb.jpg',
        width: 1280,
        height: 960,
        sortOrder: 0,
        blurredPlateUrl: null,
      },
      {
        id: 'p2',
        url: 'https://cdn.example/b.jpg',
        thumbUrl: 'https://cdn.example/b-thumb.jpg',
        width: 1280,
        height: 960,
        sortOrder: 1,
        blurredPlateUrl: null,
      },
    ],
    attributes: {},
    createdAt: '2026-04-10T12:00:00.000Z',
    updatedAt: '2026-04-10T12:00:00.000Z',
  } as unknown as Awaited<ReturnType<typeof listingsApi.get>>);
});

describe('TelegramListingView', () => {
  it('renders listing data from API', async () => {
    render(<TelegramListingView shortId="abc123" />);
    expect(await screen.findByText('Toyota Camry 2019')).toBeInTheDocument();
    expect(screen.getByText(/Махачкала, Дагестан/)).toBeInTheDocument();
    expect(screen.getByText('Описание')).toBeInTheDocument();
    expect(screen.getByText(/72 000/)).toBeInTheDocument();
  });

  it('renders photo indicators for multiple photos', async () => {
    render(<TelegramListingView shortId="abc123" />);
    await screen.findByText('Toyota Camry 2019');
    expect(screen.getByLabelText('Фото 1')).toBeInTheDocument();
    expect(screen.getByLabelText('Фото 2')).toBeInTheDocument();
  });

  it('shows error state when API fails', async () => {
    vi.spyOn(listingsApi, 'get').mockRejectedValue(new Error('boom'));
    render(<TelegramListingView shortId="abc123" />);
    expect(await screen.findByText(/Не удалось загрузить объявление/)).toBeInTheDocument();
  });
});
