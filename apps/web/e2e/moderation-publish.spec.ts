import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const API = process.env.E2E_API_URL ?? 'http://localhost:4000/v1';
const ADMIN_URL = process.env.E2E_ADMIN_URL ?? 'http://localhost:3001';
const WEB_URL = process.env.E2E_WEB_URL ?? 'http://localhost:3100';

const USER_EMAIL = process.env.E2E_USER_EMAIL ?? 'user@avto05.ru';
const USER_PASSWORD = process.env.E2E_USER_PASSWORD ?? 'password123';
const MODERATOR_EMAIL = process.env.E2E_MODERATOR_EMAIL ?? 'moderator@avto05.ru';
const MODERATOR_PASSWORD = process.env.E2E_MODERATOR_PASSWORD ?? 'password123';

interface LoginResponse {
  accessToken: string;
}

// Dev-стек принимает captchaToken=dev (см. DEV_BYPASS_TOKENS в CaptchaService).
async function apiLogin(
  request: import('@playwright/test').APIRequestContext,
  email: string,
  password: string,
): Promise<string> {
  const res = await request.post(`${API}/auth/login`, {
    data: { email, password, captchaToken: 'dev' },
    headers: { 'x-client': 'web' },
  });
  expect(res.ok(), `login ${email}: ${res.status()}`).toBeTruthy();
  return ((await res.json()) as LoginResponse).accessToken;
}

test.describe('Публикация → модерация → публикация', () => {
  test('объявление проходит премодерацию и появляется на сайте', async ({ request, browser }) => {
    const userToken = await apiLogin(request, USER_EMAIL, USER_PASSWORD);
    const auth = { authorization: `Bearer ${userToken}` };

    // Реальные id каталога берём из опубликованного объявления.
    const sampleRes = await request.get(`${API}/listings?limit=1`);
    expect(sampleRes.ok()).toBeTruthy();
    const sample = ((await sampleRes.json()) as { items: Array<{ shortId: string }> }).items[0];
    const detail = (await (await request.get(`${API}/listings/${sample.shortId}`)).json()) as {
      categoryId: string;
      brandId: string;
      modelId: string | null;
      regionId: string;
      cityId: string;
      bodyType: string;
      fuelType: string;
      transmission: string;
    };

    const title = `E2E Lada Granta ${Date.now()}`;
    const draftRes = await request.post(`${API}/listings`, {
      headers: { ...auth, 'content-type': 'application/json' },
      data: {
        categoryId: detail.categoryId,
        brandId: detail.brandId,
        modelId: detail.modelId,
        title,
        description: 'Объявление создано e2e-тестом для проверки сквозного сценария модерации.',
        price: '555000.00',
        year: 2016,
        mileage: 90000,
        bodyType: detail.bodyType,
        fuelType: detail.fuelType,
        transmission: detail.transmission,
        drive: 'FWD',
        color: 'Серый',
        condition: 'USED',
        regionId: detail.regionId,
        cityId: detail.cityId,
      },
    });
    expect(draftRes.status(), await draftRes.text()).toBe(201);
    const draft = (await draftRes.json()) as { id: string; shortId: string; status: string };
    expect(draft.status).toBe('DRAFT');

    try {
      // Фото: presign → PUT в MinIO → confirm (submit требует минимум одно).
      const photo = fs.readFileSync(path.join(process.cwd(), 'public', 'seed', 'kia-rio.jpg'));
      const presignRes = await request.post(`${API}/listings/${draft.id}/photos/upload-url`, {
        headers: { ...auth, 'content-type': 'application/json' },
        data: { contentType: 'image/jpeg', contentLength: photo.byteLength },
      });
      expect(presignRes.ok()).toBeTruthy();
      const presign = (await presignRes.json()) as { uploadUrl: string; fileKey: string };

      const uploadRes = await request.put(presign.uploadUrl, {
        headers: { 'content-type': 'image/jpeg' },
        data: photo,
      });
      expect(uploadRes.ok(), `upload: ${uploadRes.status()}`).toBeTruthy();

      const confirmRes = await request.post(`${API}/listings/${draft.id}/photos`, {
        headers: { ...auth, 'content-type': 'application/json' },
        data: { fileKey: presign.fileKey },
      });
      expect(confirmRes.status()).toBe(201);

      // Премодерация включена → отправка переводит в SUBMITTED.
      const submitRes = await request.post(`${API}/listings/${draft.id}/submit`, {
        headers: { ...auth, 'content-type': 'application/json' },
        data: {},
      });
      // На submit действует лимит 5/час на пользователя: при повторных локальных
      // прогонах тест пропускаем, а не падаем (в CI запуск один).
      if (submitRes.status() === 429) {
        test.skip(true, 'лимит submit 5/час исчерпан — повторите позже');
      }
      expect(submitRes.ok(), await submitRes.text()).toBeTruthy();
      expect(((await submitRes.json()) as { status: string }).status).toBe('SUBMITTED');

      // Модератор одобряет через админку.
      const adminCtx = await browser.newContext();
      const adminLogin = await adminCtx.request.post(`${ADMIN_URL}/api/auth/login`, {
        data: { email: MODERATOR_EMAIL, password: MODERATOR_PASSWORD, captchaToken: 'dev' },
        headers: { 'content-type': 'application/json' },
      });
      expect(adminLogin.ok()).toBeTruthy();

      const adminPage = await adminCtx.newPage();
      await adminPage.goto(`${ADMIN_URL}/moderation`, { waitUntil: 'networkidle' });
      const card = adminPage.locator('li', { hasText: title }).first();
      await expect(card).toBeVisible();
      await card.getByRole('button', { name: 'Одобрить и опубликовать' }).click();
      // Ждём именно подтверждение server action: waitForLoadState('networkidle')
      // возвращается до старта POST, и закрытие контекста отменяло одобрение
      // (объявление оставалось SUBMITTED, дальше — 404 на публичной карточке).
      await expect(adminPage.getByText('Объявление опубликовано.')).toBeVisible();
      await adminCtx.close();

      // Объявление опубликовано (источник правды — API) и доступно гостю.
      await expect
        .poll(
          async () => {
            const res = await request.get(`${API}/listings/${draft.shortId}`);
            return res.status();
          },
          { timeout: 15_000 },
        )
        .toBe(200);

      await expect
        .poll(
          async () => {
            const res = await request.get(`${WEB_URL}/listing/${draft.shortId}`, {
              timeout: 20_000,
            });
            return res.status();
          },
          { timeout: 20_000 },
        )
        .toBe(200);
      const publicRes = await request.get(`${WEB_URL}/listing/${draft.shortId}`);
      expect(await publicRes.text()).toContain(title);
    } finally {
      // Убираем тестовое объявление, чтобы не мусорить в демо-данных.
      await request.delete(`${API}/listings/${draft.id}`, { headers: auth });
    }
  });
});
