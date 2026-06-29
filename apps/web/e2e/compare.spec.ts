import { expect, test } from '@playwright/test';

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

async function stubApi(page: import('@playwright/test').Page) {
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

test.describe('compare list', () => {
  test('добавить 2 → /compare таблица → удалить один', async ({ page, context }) => {
    await stubApi(page);

    await page.goto('/compare');
    await expect(page.getByRole('heading', { name: /Сравнение/i })).toBeVisible();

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

    await context.close();
  });

  test('список переживает reload', async ({ page }) => {
    await stubApi(page);
    await page.goto('/');
    await page.evaluate(() => {
      window.localStorage.setItem('avto05:compare', JSON.stringify(['id-reload']));
    });
    await page.goto('/compare');
    await expect(page.getByRole('link', { name: /Listing id-reload/ })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('link', { name: /Listing id-reload/ })).toBeVisible();
  });

  test('CompareButton на /listing/[shortId] добавляет → бейдж → /compare', async ({ page }) => {
    await stubApi(page);
    await page.evaluate(() => window.localStorage.removeItem('avto05:compare'));

    await page.goto('/listing/listing-x');

    const addBtn = page.getByRole('button', { name: /^В сравнение$/ });
    await expect(addBtn).toBeEnabled();
    await addBtn.click();

    await expect(page.getByRole('button', { name: /^В сравнении$/, pressed: true })).toBeVisible();
    const badgeLink = page.getByRole('link', { name: /сравнения/i });
    await expect(badgeLink).toContainText('1');

    await badgeLink.click();
    await expect(page).toHaveURL(/\/compare$/);
    await expect(page.getByRole('link', { name: /Listing listing-x/ })).toBeVisible();
  });

  test('CompareButton disabled при достижении лимита 4', async ({ page }) => {
    await stubApi(page);
    await page.goto('/');
    await page.evaluate(() => {
      window.localStorage.setItem(
        'avto05:compare',
        JSON.stringify(['a', 'b', 'c', 'd']),
      );
    });

    await page.goto('/listing/listing-fifth');
    const btn = page.getByRole('button', { name: /^В сравнение$/ });
    await expect(btn).toBeDisabled();
    await expect(btn).toHaveAttribute('title', /Максимум|максим/i);
  });
});
