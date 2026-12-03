import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  store.set('avto05.accessToken', 'tok-1');
  return {
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => {
      store.set(k, v);
    }),
    deleteItemAsync: jest.fn(async (k: string) => {
      store.delete(k);
    }),
  };
});

jest.mock('expo-constants', () => ({
  default: { expoConfig: { extra: { apiBaseUrl: 'https://test.api/v1' } } },
}));

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({ shortId: 'AV5K9Q' }),
}));

jest.mock('react-native/Libraries/Linking/Linking', () => ({
  openURL: jest.fn(async () => undefined),
  addEventListener: jest.fn(),
  removeEventListener: jest.fn(),
}));

import { authApi } from '../lib/api/auth';
import { favoritesApi } from '../lib/api/favorites';
import { listingsApi } from '../lib/api/listings';
import ListingDetailScreen from '../app/listing/[shortId]';
import { SessionProvider } from '../lib/session';

const sampleListing = {
  id: 'id-1',
  shortId: 'AV5K9Q',
  authorId: 'u1',
  categoryId: 'cat-1',
  title: 'BMW X5 3.0d 2019',
  description: 'Отличный автомобиль, один владелец, обслуживание у дилера.',
  price: '2500000.00',
  currency: 'RUB',
  isNegotiable: false,
  isExchange: false,
  brandId: 'b1',
  modelId: 'm1',
  brandName: 'BMW',
  modelName: 'X5',
  regionId: 'r1',
  cityId: 'c1',
  regionName: 'Дагестан',
  cityName: 'Махачкала',
  year: 2019,
  mileage: 80_000,
  bodyType: 'SUV',
  fuelType: 'DIESEL',
  transmission: 'AUTOMATIC',
  drive: 'ALL',
  enginePower: 249,
  engineVolume: 3.0,
  color: 'чёрный',
  customsCleared: true,
  condition: 'USED',
  attributes: {},
  status: 'PUBLISHED',
  publishedAt: '2026-04-01T10:00:00.000Z',
  expiresAt: null,
  rejectReason: null,
  viewsCount: 100,
  favoritesCount: 5,
  contactsCount: 2,
  promotions: [],
  photos: [],
  // [contract-change 2026-12-03] номер в DTO не приходит — только флаги.
  hasContactPhone: true,
  contactPhoneVerified: false,
  createdAt: '2026-04-01T10:00:00.000Z',
  updatedAt: '2026-04-01T10:00:00.000Z',
};

function renderScreen() {
  return render(
    <SessionProvider>
      <ListingDetailScreen />
    </SessionProvider>,
  );
}

describe('ListingDetailScreen', () => {
  beforeEach(() => {
    mockPush.mockReset();
    jest.spyOn(authApi, 'me').mockResolvedValue({
      id: 'u1',
      email: 'u@avto05.ru',
      name: 'U',
      avatarUrl: null,
      rating: 0,
      reviewsCount: 0,
      isDealer: false,
      region: null,
      city: null,
      createdAt: '2026-05-01T00:00:00.000Z',
      emailVerifiedAt: null,
      role: 'USER',
      status: 'ACTIVE',
    } as never);
    jest.spyOn(listingsApi, 'similar').mockResolvedValue({
      items: [],
      page: { nextCursor: null, limit: 12 },
    });
  });

  it('renders title, price and gallery once loaded', async () => {
    jest.spyOn(listingsApi, 'byShortId').mockResolvedValue(sampleListing as never);

    const { findByTestId, getByTestId } = renderScreen();

    const title = await findByTestId('listing-title');
    expect(title.props.children).toContain('BMW');
    expect(getByTestId('listing-price')).toBeTruthy();
    expect(getByTestId('listing-gallery')).toBeTruthy();
  });

  it('toggles favorite via favoritesApi.add when authenticated', async () => {
    jest.spyOn(listingsApi, 'byShortId').mockResolvedValue(sampleListing as never);
    const addSpy = jest.spyOn(favoritesApi, 'add').mockResolvedValue({
      favorited: true,
      favoritesCount: 6,
    });

    const { findByTestId } = renderScreen();

    const favBtn = await findByTestId('listing-fav');
    fireEvent.press(favBtn);

    await waitFor(() => expect(addSpy).toHaveBeenCalledWith('id-1'));
  });

  it('renders error state when listing fails to load', async () => {
    jest.spyOn(listingsApi, 'byShortId').mockRejectedValue(new Error('Not found'));

    const { findByTestId } = renderScreen();

    const err = await findByTestId('listing-error');
    expect(err).toBeTruthy();
  });

  // [contract-change 2026-12-03] Номер больше не приходит в DTO: кнопка звонка
  // обязана сходить в contact-reveal и только потом открыть tel:.
  it('получает номер через contact-reveal и открывает tel:', async () => {
    jest.spyOn(listingsApi, 'byShortId').mockResolvedValue(sampleListing as never);
    const revealSpy = jest.spyOn(listingsApi, 'revealContact').mockResolvedValue({
      phone: '+79281112233',
      phoneFormatted: '+7 (928) 111-22-33',
      source: 'LISTING_PHONE',
      verified: false,
      revealedAt: '2026-12-03T10:00:00.000Z',
    });
    const openUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);

    const { findByTestId } = renderScreen();
    fireEvent.press(await findByTestId('listing-call'));

    await waitFor(() => expect(revealSpy).toHaveBeenCalledWith('id-1'));
    await waitFor(() => expect(openUrl).toHaveBeenCalledWith('tel:+79281112233'));
  });

  it('без телефона показывает заглушку и не дёргает reveal', async () => {
    jest
      .spyOn(listingsApi, 'byShortId')
      .mockResolvedValue({ ...sampleListing, hasContactPhone: false } as never);
    const revealSpy = jest.spyOn(listingsApi, 'revealContact').mockClear();

    const { findByTestId } = renderScreen();

    expect(await findByTestId('listing-no-phone')).toBeTruthy();
    expect(revealSpy).not.toHaveBeenCalled();
  });
});
