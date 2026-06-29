// [track-W14] e2e: /dismantlers + DealerTypeBadge на профиле продавца.
import { expect, test } from '@playwright/test';

const dismantlersResponse = {
  items: [
    {
      userId: 'dealer-1',
      name: 'Магомед',
      avatarUrl: null,
      type: 'DISMANTLING',
      companyName: 'Авторазборка №1',
      region: 'Дагестан',
      city: 'Махачкала',
      regionId: 'reg-dag',
      listingsCount: 12,
      createdAt: '2026-04-10T08:00:00.000Z',
    },
    {
      userId: 'dealer-2',
      name: 'Иса',
      avatarUrl: null,
      type: 'DISMANTLING',
      companyName: 'Разборка Хасавюрт',
      region: 'Дагестан',
      city: 'Хасавюрт',
      regionId: 'reg-dag',
      listingsCount: 0,
      createdAt: '2026-03-01T08:00:00.000Z',
    },
  ],
  page: { nextCursor: null, limit: 50 },
};

const regionsResponse = {
  items: [
    { id: 'reg-dag', iso: 'RU-DA', name: 'Дагестан' },
    { id: 'reg-che', iso: 'RU-CE', name: 'Чечня' },
  ],
};

async function stubDealersApi(page: import('@playwright/test').Page) {
  await page.route('**/dealers**', async (route, request) => {
    const url = new URL(request.url());
    if (url.searchParams.get('regionId') === 'reg-che') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [], page: { nextCursor: null, limit: 50 } }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(dismantlersResponse),
    });
  });
  await page.route('**/catalog/regions', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(regionsResponse),
    });
  });
}

test('/dismantlers рендерит карточки разборок', async ({ page }) => {
  await stubDealersApi(page);
  await page.goto('/dismantlers');
  await expect(page.getByRole('heading', { name: 'Авторазборки' })).toBeVisible();
  await expect(page.getByText('Авторазборка №1')).toBeVisible();
  const badges = page.getByTestId('dealer-type-badge');
  await expect(badges.first()).toBeVisible();
  await expect(badges.first()).toHaveAttribute('data-dealer-type', 'DISMANTLING');
});

test('/dismantlers фильтр по региону скрывает дилеров', async ({ page }) => {
  await stubDealersApi(page);
  await page.goto('/dismantlers?regionId=reg-che');
  await expect(page.getByText('В этом регионе пока нет разборок')).toBeVisible();
});

test('SellerPage показывает DealerTypeBadge при dealerType', async ({ page }) => {
  await page.route('**/users/test-user**', async (route, request) => {
    const url = new URL(request.url());
    if (url.pathname.endsWith('/listings')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [], page: { nextCursor: null, limit: 12 } }),
      });
      return;
    }
    if (url.pathname.endsWith('/reviews')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [], page: { nextCursor: null, limit: 5 } }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'test-user',
        name: 'Тест Дилер',
        avatarUrl: null,
        rating: 4.5,
        reviewsCount: 10,
        isDealer: true,
        region: 'Дагестан',
        city: 'Махачкала',
        createdAt: '2026-01-01T00:00:00.000Z',
        badges: [],
        ratingSummary: { count: 10, average: 4.5, distribution: { 1: 0, 2: 0, 3: 1, 4: 3, 5: 6 } },
        dealerType: 'DISMANTLING',
      }),
    });
  });

  await page.goto('/users/test-user');
  const badge = page.getByTestId('dealer-type-badge');
  await expect(badge).toBeVisible();
  await expect(badge).toHaveAttribute('data-dealer-type', 'DISMANTLING');
});
