import { expect, test } from '@playwright/test';

const API = process.env.E2E_API_URL ?? 'http://localhost:4000/v1';
const ADMIN_URL = process.env.E2E_ADMIN_URL ?? 'http://localhost:3001';
const WEB_URL = process.env.E2E_WEB_URL ?? 'http://localhost:3100';

const REPORTER_EMAIL = process.env.E2E_MODERATOR_EMAIL ?? 'moderator@avto05.ru';
const REPORTER_PASSWORD = process.env.E2E_MODERATOR_PASSWORD ?? 'password123';

// Жалоба → админская очередь → отклонение жалобы.
// Комментарий помечаем префиксом e2e-report, чтобы такие записи можно было
// вычистить запросом: DELETE FROM "Report" WHERE comment LIKE 'e2e-report%'.
test.describe('Жалобы', () => {
  test('пользователь жалуется на объявление, модератор отклоняет жалобу', async ({
    request,
    browser,
  }) => {
    const loginRes = await request.post(`${API}/auth/login`, {
      data: { email: REPORTER_EMAIL, password: REPORTER_PASSWORD, captchaToken: 'dev' },
      headers: { 'x-client': 'web' },
    });
    expect(loginRes.ok()).toBeTruthy();
    const { accessToken } = (await loginRes.json()) as { accessToken: string };

    // Берём объявление, на которое у этого пользователя ещё нет открытой жалобы:
    // демо-данные могут содержать открытые жалобы, и тогда POST вернёт 409.
    const openReportsRes = await request.get(`${API}/admin/reports?status=OPEN&limit=100`, {
      headers: { authorization: `Bearer ${accessToken}` },
    });
    const openTargets = new Set(
      ((await openReportsRes.json()) as { items: Array<{ targetId: string }> }).items.map(
        (item) => item.targetId,
      ),
    );

    const list = (await (await request.get(`${API}/listings?limit=10`)).json()) as {
      items: Array<{ id: string; shortId: string; title: string }>;
    };
    const listing = list.items.find((item) => !openTargets.has(item.id));
    expect(listing, 'нужно хотя бы одно объявление без открытой жалобы').toBeTruthy();
    const comment = `e2e-report ${Date.now()}: требует предоплату`;

    // 1. Жалоба через UI карточки объявления
    const ctx = await browser.newContext();
    await ctx.request.post(`${API}/auth/login`, {
      data: { email: REPORTER_EMAIL, password: REPORTER_PASSWORD, captchaToken: 'dev' },
      headers: { 'content-type': 'application/json', 'x-client': 'web' },
    });
    const page = await ctx.newPage();
    await page.addInitScript((token) => {
      try {
        window.sessionStorage.setItem('avto05.accessToken', token);
        document.cookie = 'avto05_has_session=1; path=/';
        // Гасим cookie-баннер: он тоже role="dialog" и мешает селекторам.
        window.localStorage.setItem('avto05.cookieConsent', 'all');
      } catch {
        /* noop */
      }
    }, accessToken);

    await page.goto(`${WEB_URL}/listing/${listing!.shortId}`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Пожаловаться' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Жалоба на объявление' });
    await expect(dialog).toBeVisible();
    await page.getByRole('radio', { name: 'Мошенничество' }).check();
    await page.getByPlaceholder('Что не так?').fill(comment);
    await page.getByRole('button', { name: 'Отправить жалобу' }).click();
    await expect(page.getByText('Жалоба отправлена')).toBeVisible();
    await ctx.close();

    // 2. Модератор видит жалобу и отклоняет её
    const adminCtx = await browser.newContext();
    const adminLogin = await adminCtx.request.post(`${ADMIN_URL}/api/auth/login`, {
      data: { email: REPORTER_EMAIL, password: REPORTER_PASSWORD, captchaToken: 'dev' },
      headers: { 'content-type': 'application/json' },
    });
    expect(adminLogin.ok()).toBeTruthy();

    const adminPage = await adminCtx.newPage();
    await adminPage.goto(`${ADMIN_URL}/reports`, { waitUntil: 'networkidle' });
    const card = adminPage.locator('li', { hasText: comment }).first();
    await expect(card).toBeVisible();
    await card.getByPlaceholder('Резолюция (видна в audit-логе)').fill('e2e: нарушения нет');
    await card.getByRole('button', { name: 'Отклонить жалобу' }).click();
    await adminPage.waitForLoadState('networkidle');
    await expect(adminPage.locator('li', { hasText: comment })).toHaveCount(0);
    await adminCtx.close();
  });
});
