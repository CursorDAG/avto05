// [track-W13] e2e: витрина /parts, переключатель kind на /search, шаг 0
// формы /listing/new, блок parts на детальной карточке.
import { expect, test } from '@playwright/test';

const partsTreeResponse = {
  items: [
    {
      id: 'cat-parts',
      parentId: null,
      slug: 'parts',
      name: 'Запчасти',
      iconUrl: null,
      isActive: true,
      sortOrder: 0,
      children: [
        {
          id: 'cat-engine',
          parentId: 'cat-parts',
          slug: 'parts/engine',
          name: 'Двигатель',
          iconUrl: null,
          isActive: true,
          sortOrder: 1,
          children: [],
        },
        {
          id: 'cat-brakes',
          parentId: 'cat-parts',
          slug: 'parts/brakes',
          name: 'Тормоза',
          iconUrl: null,
          isActive: true,
          sortOrder: 2,
          children: [],
        },
        {
          id: 'cat-wheels',
          parentId: 'cat-parts',
          slug: 'parts/wheels-tires',
          name: 'Колёса и шины',
          iconUrl: null,
          isActive: true,
          sortOrder: 3,
          children: [],
        },
      ],
    },
  ],
};

const emptyListings = {
  items: [],
  page: { nextCursor: null, limit: 24 },
};

async function stubCommon(page: import('@playwright/test').Page) {
  await page.route('**/categories**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(partsTreeResponse),
    });
  });
  await page.route('**/listings*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(emptyListings),
    });
  });
  await page.route('**/catalog/regions', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [{ id: 'reg-dag', iso: 'RU-DA', name: 'Дагестан' }] }),
    });
  });
  await page.route('**/catalog/brands', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [{ id: 'brand-1', name: 'BMW' }] }),
    });
  });
  await page.route('**/catalog/categories', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [] }),
    });
  });
}

test('/parts рендерит витрину категорий', async ({ page }) => {
  await stubCommon(page);
  await page.goto('/parts');
  await expect(page.getByRole('heading', { name: /Запчасти и аксессуары/ })).toBeVisible();
  const tiles = page.getByTestId('parts-category-card');
  await expect(tiles.first()).toBeVisible();
  // Клик на тайл ведёт на /search с правильными параметрами.
  await tiles.first().click();
  await expect(page).toHaveURL(/\/search\?kind=PART&partCategorySlug=parts%2F/);
});

test('/search — переключатель Авто|Запчасти переводит фильтры в parts-режим', async ({ page }) => {
  await stubCommon(page);
  await page.goto('/search');
  const toggle = page.getByTestId('search-kind-toggle');
  await expect(toggle).toBeVisible();
  await toggle.getByRole('radio', { name: 'Запчасти' }).click();
  await expect(page).toHaveURL(/kind=PART/);
  await expect(page.getByTestId('parts-filter-category')).toBeVisible();
});

test('/listing/new показывает шаг 0 — выбор kind', async ({ page }) => {
  // Без токена клиент-сторонняя проверка делает редирект на /login. Проверяем
  // только разметку до редиректа; устанавливаем токен в localStorage.
  await page.addInitScript(() => {
    window.localStorage.setItem('avto05_access_token', 'test-token');
  });
  await stubCommon(page);
  await page.goto('/listing/new');
  const selector = page.getByTestId('kind-selector');
  await expect(selector).toBeVisible();
  await expect(selector.getByText('Запчасть')).toBeVisible();
});
