import { expect, test, type Page } from '@playwright/test';

const API = 'http://127.0.0.1:4000/v1';

// dev-seed: 8 PUBLISHED, по одному в Махачкале/Дербенте/Каспийске/Хасавюрте
// и по одному в регионах СКФО (Владикавказ, Ставрополь, Нальчик, Грозный).
const DAGESTAN_CITIES = ['Махачкала', 'Каспийск', 'Хасавюрт', 'Дербент'];
const FOREIGN_CITIES = ['Владикавказ', 'Ставрополь', 'Нальчик', 'Грозный'];

async function dismissCookies(page: Page): Promise<void> {
  const accept = page.getByRole('button', { name: /Принять/i });
  if (await accept.count()) await accept.first().click();
}

async function chooseCity(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: /Ваш город/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Выбор города' });
  await expect(dialog).toBeVisible();
  await dialog.getByPlaceholder('Начните вводить город').fill(name);
  await page.waitForTimeout(700);
  await dialog.locator('li button').filter({ hasText: name }).first().click();
}

test.describe('Выбор города', () => {
  test.use({
    geolocation: { latitude: 42.98, longitude: 47.5 },
    permissions: ['geolocation'],
  });

  test('город меняется вручную и влияет на выдачу', async ({ page }) => {
    await page.goto('/');
    await dismissCookies(page);

    // Витрина перезапрашивается сразу после смены города — это ответ с cityId.
    const response = page.waitForResponse(
      (res) => res.url().includes('/listings?') && res.url().includes('cityId='),
    );
    await chooseCity(page, 'Дербент');
    expect((await response).status()).toBe(200);

    await expect(page.locator('header')).toContainText('Дербент');
    const cookie = (await page.context().cookies()).find((c) => c.name === 'avto05_city');
    expect(cookie?.value).toBeTruthy();

    // Регрессия: раньше витрина перемешивала объявления города, региона и SSR,
    // поэтому в ленте выбранного города оказывались чужие города.
    const showcase = page.getByTestId('home-showcase');
    await expect(showcase.getByRole('heading', { level: 3 }).first()).toBeVisible();
    await expect(showcase).toContainText('Дербент');
    for (const foreign of [...FOREIGN_CITIES, 'Махачкала', 'Каспийск', 'Хасавюрт']) {
      await expect(showcase).not.toContainText(foreign);
    }
  });

  test('город без объявлений показывает регион, а не чужие регионы', async ({ page }) => {
    await page.goto('/');
    await dismissCookies(page);

    // В Буйнакске нет PUBLISHED-объявлений → fallback на Республику Дагестан.
    await chooseCity(page, 'Буйнакск');

    const showcase = page.getByTestId('home-showcase');
    await expect(showcase.getByRole('heading', { level: 3 }).first()).toBeVisible();
    await expect(showcase).toContainText('Каспийск');
    for (const foreign of FOREIGN_CITIES) {
      await expect(showcase).not.toContainText(foreign);
    }
  });

  test('текстовый поиск не теряет выбранный город', async ({ page, request }) => {
    const citiesResponse = await request.get(
      `${API}/catalog/cities/search?q=${encodeURIComponent('Дербент')}&limit=1`,
    );
    expect(citiesResponse.ok()).toBeTruthy();
    const cities = (await citiesResponse.json()) as {
      items: Array<{ id: string; name: string }>;
    };
    const derbent = cities.items[0];
    expect(derbent?.name).toBe('Дербент');

    // Раньше при наличии q страница уходила в каскадный /listings/smart,
    // который не принимает cityId, — фильтр города терялся.
    await page.goto(`/search?cityId=${derbent.id}&q=${encodeURIComponent('киа')}`);
    await dismissCookies(page);

    const results = page.getByTestId('search-results');
    await expect(results).toBeVisible();
    await expect(results.getByText('Kia Rio 2019, 1.6 AT')).toBeVisible();
    await expect(results).toContainText('Дербент');
    for (const foreign of [...FOREIGN_CITIES, ...DAGESTAN_CITIES]) {
      if (foreign === 'Дербент') continue;
      await expect(results).not.toContainText(foreign);
    }
  });

  test('геолокация предлагает ближайший город и сохраняет регион', async ({ page }) => {
    await page.goto('/');
    await dismissCookies(page);

    await page.getByRole('button', { name: /Ваш город/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Выбор города' });
    await dialog.getByRole('button', { name: 'Определить местоположение' }).click();

    await expect(dialog.getByText(/Определили:/)).toBeVisible({ timeout: 15_000 });
    await dialog.getByRole('button', { name: 'Да, это мой город' }).click();

    const cookie = (await page.context().cookies()).find((c) => c.name === 'avto05_city');
    const parsed = JSON.parse(decodeURIComponent(cookie!.value)) as { regionId?: string };
    expect(parsed.regionId).toBeTruthy();
  });
});
