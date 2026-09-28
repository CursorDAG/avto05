import { expect, test, type Page } from '@playwright/test';

// Все три e2e-сценария трека A. Запускать против поднятого dev-стека:
//   pnpm --filter @avto05/web test:e2e
// MailHog UI: http://localhost:8025 — оттуда читаем письма с ссылками.
// whatsapp-mock log: docker compose logs whatsapp-mock — там видны OTP сообщения.

const API = process.env.E2E_API_URL ?? 'http://localhost:4000/v1';
const MAILHOG = process.env.E2E_MAILHOG_URL ?? 'http://localhost:8025/api/v2';
const WA_MOCK = process.env.E2E_WAMOCK_URL ?? 'http://localhost:3030';

function uniqueEmail(): string {
  return `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.test`;
}

async function fetchLatestEmailLink(emailTo: string, urlMatcher: RegExp): Promise<string> {
  for (let i = 0; i < 30; i++) {
    const res = await fetch(`${MAILHOG}/messages?limit=50`);
    const data = (await res.json()) as { items?: Array<{ Content: { Body: string; Headers: { To?: string[] } } }> };
    const item = (data.items ?? []).find((m) => m.Content.Headers.To?.some((to) => to.includes(emailTo)));
    if (item) {
      const m = urlMatcher.exec(item.Content.Body);
      if (m) return m[0];
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`mail with link ${urlMatcher} for ${emailTo} not found`);
}

// Правильную позицию пазла знает только API, поэтому проверку подменяем пропуском `dev`:
// его принимает только API с NODE_ENV=development|test.
async function solveCaptcha(page: Page): Promise<void> {
  await page.route('**/auth/captcha/verify', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ token: 'dev', expiresIn: 300 }),
    }),
  );
  const widget = page.getByTestId('captcha-widget');
  await expect(widget).toHaveAttribute('data-state', 'ready');
  const slider = widget.getByRole('slider');
  await slider.fill('120');
  await slider.press('Enter');
  await expect(widget).toHaveAttribute('data-state', 'valid');
}

test('register → verify email → login → /me рендерится', async ({ page }) => {
  const email = uniqueEmail();
  const password = 'password-12345';

  await page.goto('/register');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Ваше имя').fill('E2E User');
  await page.getByLabel('Пароль', { exact: true }).fill(password);
  await solveCaptcha(page);
  await page.getByRole('button', { name: /создать аккаунт/i }).click();
  await expect(page.getByText(/проверьте почту/i)).toBeVisible();

  const verifyLink = await fetchLatestEmailLink(email, /https?:\/\/[^\s"<]+\/verify-email\?token=[A-Za-z0-9_-]+/);
  await page.goto(verifyLink.replace(/^https?:\/\/[^/]+/, ''));
  await page.getByRole('button', { name: /подтвердить email/i }).click();
  await expect(page.getByText(/email подтверждён/i)).toBeVisible();

  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Пароль').fill(password);
  await solveCaptcha(page);
  await page.getByRole('button', { name: /войти/i }).click();
  await page.waitForURL('**/me');
  await expect(page.getByText('E2E User')).toBeVisible();
});

test('forgot → reset → новый пароль работает', async ({ page, request }) => {
  const email = uniqueEmail();
  await request.post(`${API}/auth/register`, {
    data: { email, password: 'old-password-1', name: 'E2E', captchaToken: 'dev' },
  });
  // подтверждать email не обязательно — forgot работает на любом существующем

  await page.goto('/forgot');
  await page.getByLabel('Email').fill(email);
  await solveCaptcha(page);
  await page.getByRole('button', { name: /отправить ссылку/i }).click();
  await expect(page.getByText(/письмо отправлено/i)).toBeVisible();

  const resetLink = await fetchLatestEmailLink(email, /https?:\/\/[^\s"<]+\/reset\?token=[A-Za-z0-9_-]+/);
  await page.goto(resetLink.replace(/^https?:\/\/[^/]+/, ''));
  await page.getByLabel('Новый пароль').fill('new-password-9');
  await page.getByLabel('Повторите пароль').fill('new-password-9');
  await page.getByRole('button', { name: /сохранить пароль/i }).click();
  await expect(page.getByText(/пароль обновлён/i)).toBeVisible();
});

test('phone-verify полный цикл (WA mock получил → ввести код → verified)', async ({ page, request }) => {
  const email = uniqueEmail();
  await request.post(`${API}/auth/register`, {
    data: { email, password: 'pw-12345678', name: 'E2E Phone', captchaToken: 'dev' },
  });
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Пароль').fill('pw-12345678');
  await solveCaptcha(page);
  await page.getByRole('button', { name: /войти/i }).click();
  await page.waitForURL('**/me');

  await page.goto('/verify-phone');
  const phone = `+7928${Math.floor(1_000_000 + Math.random() * 9_000_000)}`;
  await page.getByLabel(/Телефон/i).fill(phone);
  await page.getByRole('button', { name: /получить код/i }).click();

  // Достаём OTP из mock-сервера: его /tmp/wa-mock.log — но
  // для простоты в e2e читаем код из контейнерного лога через побочный API
  // (этот e2e ожидает что WA_MOCK выставит /messages эндпоинт; иначе
  // тест помечен как известный pending до пополнения мока — track-A README).
  const logRes = await request.get(`${WA_MOCK}/messages?phone=${encodeURIComponent(phone)}`);
  test.skip(!logRes.ok(), 'whatsapp-mock /messages нет — расширь infra/whatsapp-mock');
  const log = (await logRes.json()) as { last?: { code?: string } };
  const code = log.last?.code ?? '';
  test.skip(!code, 'OTP не извлечён из mock-сервера');

  for (let i = 0; i < code.length; i++) {
    const cell = page.getByLabel(`Цифра ${i + 1} из 6`);
    await cell.fill(code[i]!);
  }
  await page.getByRole('button', { name: /подтвердить/i }).click();
  await expect(page.getByText(/телефон подтверждён/i)).toBeVisible();
});
