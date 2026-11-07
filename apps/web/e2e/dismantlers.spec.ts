// [track-W14] e2e: /dismantlers + DealerTypeBadge на профиле продавца.
//
// Страницы рендерятся на сервере (RSC), поэтому page.route() со стабами до них
// не доходит — проверяем на реальном dev-API. Данные готовит seed дев-базы
// (pnpm --filter @avto05/db seed:dev): демо-разборка «Авторазборка «Кавказ»».
// Если дилеров нет, тесты скипаются с подсказкой, а не падают.
import { expect, test, type APIRequestContext } from '@playwright/test';

const API = process.env.E2E_API_URL ?? 'http://localhost:4000/v1';

interface DealerItem {
  userId: string;
  name: string;
  companyName: string;
  type: string;
  region: string | null;
  city: string | null;
  regionId: string | null;
}

interface RegionItem {
  id: string;
  name: string;
}

async function listDealers(
  request: APIRequestContext,
  query: Record<string, string> = {},
): Promise<DealerItem[]> {
  const params = new URLSearchParams({ type: 'DISMANTLING', limit: '50', ...query });
  const res = await request.get(`${API}/dealers?${params.toString()}`);
  if (!res.ok()) return [];
  const body = (await res.json()) as { items?: DealerItem[] };
  return body.items ?? [];
}

async function listRegions(request: APIRequestContext): Promise<RegionItem[]> {
  const res = await request.get(`${API}/catalog/regions`);
  if (!res.ok()) return [];
  const body = (await res.json()) as { items?: RegionItem[] };
  return body.items ?? [];
}

const SEED_HINT = 'в dev-базе нет дилеров DISMANTLING — выполните pnpm --filter @avto05/db seed:dev';

test('/dismantlers рендерит карточки разборок', async ({ page, request }) => {
  const dealers = await listDealers(request);
  test.skip(dealers.length === 0, SEED_HINT);
  const dealer = dealers[0]!;

  await page.goto('/dismantlers');
  await expect(page.getByRole('heading', { name: 'Авторазборки' })).toBeVisible();

  const card = page.locator('li', { hasText: dealer.companyName }).first();
  await expect(card).toBeVisible();
  const badge = card.getByTestId('dealer-type-badge');
  await expect(badge).toHaveAttribute('data-dealer-type', 'DISMANTLING');
  await expect(card.getByRole('link', { name: /Открыть профиль/ })).toHaveAttribute(
    'href',
    `/users/${dealer.userId}`,
  );
});

test('/dismantlers фильтрует по региону', async ({ page, request }) => {
  const dealers = await listDealers(request);
  test.skip(dealers.length === 0, SEED_HINT);
  const withRegion = dealers.find((d) => d.regionId);
  test.skip(!withRegion, 'у демо-дилера не заполнен регион — фильтр проверить нечем');

  await page.goto(`/dismantlers?regionId=${encodeURIComponent(withRegion!.regionId!)}`);
  await expect(page.getByText(withRegion!.companyName)).toBeVisible();

  // Ищем регион без разборок, чтобы проверить пустое состояние, а не только
  // положительный фильтр: каталог отсортирован по priorityWeight, берём первые 15.
  let emptyRegionId: string | null = null;
  for (const region of (await listRegions(request)).slice(0, 15)) {
    if (region.id === withRegion!.regionId) continue;
    if ((await listDealers(request, { regionId: region.id })).length === 0) {
      emptyRegionId = region.id;
      break;
    }
  }
  test.skip(!emptyRegionId, 'во всех регионах есть разборки — пустое состояние не проверить');

  await page.goto(`/dismantlers?regionId=${encodeURIComponent(emptyRegionId!)}`);
  await expect(page.getByText('В этом регионе пока нет разборок')).toBeVisible();
  await expect(page.getByText(withRegion!.companyName)).toHaveCount(0);
});

test('SellerPage показывает DealerTypeBadge при dealerType', async ({ page, request }) => {
  const dealers = await listDealers(request);
  test.skip(dealers.length === 0, SEED_HINT);
  const dealer = dealers[0]!;

  await page.goto(`/users/${dealer.userId}`);
  const badge = page.getByTestId('dealer-type-badge').first();
  await expect(badge).toBeVisible();
  await expect(badge).toHaveAttribute('data-dealer-type', 'DISMANTLING');
});
