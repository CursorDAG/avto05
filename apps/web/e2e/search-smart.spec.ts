import { expect, test, type Page } from '@playwright/test';

const REGION = 'a2kn57m4x4c8hahm37kta912'; // Республика Дагестан (dev seed)

async function dismissCookies(page: Page) {
  const accept = page.getByRole('button', { name: /Принять/i });
  if (await accept.count()) {
    await accept.first().click();
    await page.waitForTimeout(200);
  }
}

test.describe('Умный поиск и сортировка', () => {
  test('на /search есть полоса поиска и она сохраняет фильтры', async ({ page }) => {
    await page.goto(`/search?regionId=${REGION}`);
    await dismissCookies(page);

    const input = page.getByPlaceholder('Марка, модель или город').first();
    await expect(input).toBeVisible();

    await input.fill('нива');
    await page.waitForTimeout(700);
    const option = page.getByRole('option').filter({ hasText: 'LADA (ВАЗ) Niva' }).first();
    await expect(option).toBeVisible();
    await option.click();

    await expect.poll(() => page.url()).toContain('modelId=');
    expect(page.url()).toContain(`regionId=${REGION}`);
  });

  test('свободный запрос на /search сохраняет регион', async ({ page }) => {
    await page.goto(`/search?regionId=${REGION}`);
    await dismissCookies(page);

    const input = page.getByPlaceholder('Марка, модель или город').first();
    await input.fill('нива');
    await input.press('Enter');

    await expect.poll(() => page.url()).toContain('q=');
    expect(page.url()).toContain(`regionId=${REGION}`);

    // Честный фильтр по региону: Niva в Дагестане нет (она во Владикавказе),
    // поэтому выдача пустая. Раньше каскадный /listings/smart игнорировал
    // regionId и показывал объявление из чужого региона.
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Ничего не нашли');
    await expect(page.getByTestId('search-results')).toHaveCount(0);
    await expect(page.getByText('LADA Niva Legend 2022')).toHaveCount(0);
  });

  test('текстовый запрос вместе с регионом не выводит чужие города', async ({ page }) => {
    // Позитивный кейс того же фикса: q + regionId должны идти в обычный
    // /listings и отдавать объявления только этого региона.
    await page.goto(`/search?regionId=${REGION}&q=${encodeURIComponent('веста')}`);
    await dismissCookies(page);

    const results = page.getByTestId('search-results');
    await expect(results).toBeVisible();
    await expect(results.getByText('LADA Vesta 2021, 1.6 MT')).toBeVisible();
    await expect(results).toContainText('Каспийск');
    for (const foreign of ['Владикавказ', 'Ставрополь', 'Нальчик', 'Грозный']) {
      await expect(results).not.toContainText(foreign);
    }
  });

  test('сортировка применяется сразу и меняет URL', async ({ page }) => {
    await page.goto('/search');
    await dismissCookies(page);

    const sort = page
      .locator('select')
      .filter({ has: page.locator('option[value="PRICE_ASC"]') })
      .first();
    await expect(sort).toBeVisible();
    await sort.selectOption('PRICE_ASC');

    // Контрол обязан обновиться оптимистично, до ответа сервера.
    await expect(sort).toHaveValue('PRICE_ASC');
    await expect.poll(() => page.url()).toContain('sort=PRICE_ASC');
  });

  test('на главной подсказки ведут на поиск по тексту', async ({ page }) => {
    await page.goto('/');
    await dismissCookies(page);

    const input = page.getByPlaceholder('Марка, модель или город').first();
    await input.fill('нива');
    await page.waitForTimeout(700);
    const submit = page.getByRole('option').filter({ hasText: 'Искать «нива»' }).first();
    await expect(submit).toBeVisible();
    await submit.click();

    await expect.poll(() => page.url()).toContain('q=');
  });

  test('витрина персонализируется по истории поиска', async ({ page, request }) => {
    const brands = (await (
      await request.get('http://127.0.0.1:4000/v1/catalog/brands')
    ).json()) as { items: Array<{ id: string; name: string }> };
    const lada = brands.items.find((b) => b.name.startsWith('LADA'));
    expect(lada).toBeTruthy();

    await page.goto(`/search?brandId=${lada!.id}`);
    await dismissCookies(page);
    await page.waitForTimeout(1200);

    const personalized = page.waitForResponse(
      (res) => res.url().includes('/listings?') && res.url().includes(`brandId=${lada!.id}`),
    );
    await page.goto('/');
    await personalized;

    await expect(page.getByRole('heading', { level: 3 }).first()).toContainText('LADA');
  });
});
