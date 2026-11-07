import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const API = process.env.E2E_API_URL ?? 'http://localhost:4000/v1';

const listingMock = (id: string) => ({
  id,
  shortId: id,
  title: `Listing ${id}`,
  price: '1000000',
  currency: 'RUB',
  year: 2020,
  mileage: 50000,
  brandName: 'Toyota',
  modelName: 'Camry',
  cityName: 'Махачкала',
  regionName: 'Дагестан',
  status: 'PUBLISHED',
  authorId: 'author-1',
  photos: [{ url: 'https://placehold.co/400x300/png' }],
});

// /compare — клиентская страница: данные объявлений она тянет из браузера,
// поэтому подмена запросов через page.route() здесь работает.
async function stubListingApi(page: Page) {
  await page.route('**/listings/**/price-history', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [] }) });
  });
  await page.route('**/listings/*', async (route, request) => {
    const url = new URL(request.url());
    const id = url.pathname.split('/').pop() ?? 'x';
    if (url.pathname.includes('/price-history')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [] }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(listingMock(id)) });
  });
}

// Страница /listing/[shortId] — RSC: fetch идёт с сервера Next, page.route() его
// не перехватывает (стаб с listing-x работал только на старом клиентском рендере).
// Поэтому берём реальное объявление из dev-базы; пустая база = нечего проверять.
async function firstPublishedShortId(request: APIRequestContext): Promise<string | null> {
  const res = await request.get(`${API}/listings?limit=1&sort=DATE_DESC`);
  if (!res.ok()) return null;
  const data = (await res.json()) as { items?: Array<{ shortId?: string }> };
  return data.items?.[0]?.shortId ?? null;
}

test.describe('compare list', () => {
  test('добавить 2 → /compare таблица → удалить один', async ({ page }) => {
    await stubListingApi(page);

    await page.goto('/compare');
    await expect(page.getByRole('heading', { name: /Сравнение/i })).toBeVisible();

    // localStorage доступен только на реальном origin: evaluate до goto падал
    // с SecurityError на about:blank.
    await page.evaluate(() => {
      window.localStorage.setItem('avto05:compare', JSON.stringify(['id-1', 'id-2']));
    });

    await page.reload();
    await expect(page.getByRole('link', { name: /Listing id-1/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Listing id-2/ })).toBeVisible();

    const badgeLink = page.getByRole('link', { name: /сравнения/i });
    await expect(badgeLink).toContainText('2');

    await page.getByRole('button', { name: /Убрать из сравнения/i }).first().click();

    await expect(page.getByRole('link', { name: /Listing id-1/ })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Listing id-2/ })).toBeVisible();
    await expect(badgeLink).toContainText('1');

    const stored = await page.evaluate(() => window.localStorage.getItem('avto05:compare'));
    expect(JSON.parse(stored ?? '[]')).toEqual(['id-2']);
  });

  test('список переживает reload', async ({ page }) => {
    await stubListingApi(page);
    await page.goto('/');
    await page.evaluate(() => {
      window.localStorage.setItem('avto05:compare', JSON.stringify(['id-reload']));
    });
    await page.goto('/compare');
    await expect(page.getByRole('link', { name: /Listing id-reload/ })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('link', { name: /Listing id-reload/ })).toBeVisible();
  });

  test('CompareButton на /listing/[shortId] добавляет → бейдж → /compare', async ({
    page,
    request,
  }) => {
    const shortId = await firstPublishedShortId(request);
    test.skip(!shortId, 'в dev-базе нет опубликованных объявлений — проверять нечего');
    await stubListingApi(page);
    await page.goto('/');
    await page.evaluate(() => window.localStorage.removeItem('avto05:compare'));

    await page.goto(`/listing/${shortId}`);

    const addBtn = page.getByRole('button', { name: /^В сравнение$/ });
    await expect(addBtn).toBeEnabled();
    await addBtn.click();

    await expect(page.getByRole('button', { name: /^В сравнении$/, pressed: true })).toBeVisible();
    const badgeLink = page.getByRole('link', { name: /сравнения/i });
    await expect(badgeLink).toContainText('1');

    await badgeLink.click();
    await expect(page).toHaveURL(/\/compare$/);
    await expect(page.getByRole('link', { name: new RegExp(`Listing ${shortId}`) })).toBeVisible();
  });

  test('CompareButton disabled при достижении лимита 4', async ({ page, request }) => {
    const shortId = await firstPublishedShortId(request);
    test.skip(!shortId, 'в dev-базе нет опубликованных объявлений — проверять нечего');
    await page.goto('/');
    await page.evaluate(() => {
      window.localStorage.setItem(
        'avto05:compare',
        JSON.stringify(['a', 'b', 'c', 'd']),
      );
    });

    await page.goto(`/listing/${shortId}`);
    const btn = page.getByRole('button', { name: /^В сравнение$/ });
    await expect(btn).toBeDisabled();
    await expect(btn).toHaveAttribute('title', /Максимум|максим/i);
  });
});
