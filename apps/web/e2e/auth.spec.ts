import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

// Сценарии трека A (регистрация/вход/сброс/телефон). Полный прогон требует
// поднятого dev-стека: API :4000, web :3100, MailHog :8025, whatsapp-mock :3030
// (см. HANDOVER и RUNBOOK). Смоук-набор эти спеки не использует.

const API = process.env.E2E_API_URL ?? 'http://localhost:4000/v1';
const MAILHOG = process.env.E2E_MAILHOG_URL ?? 'http://localhost:8025/api/v2';

interface MailHogMessage {
  Content: { Body: string; Headers: { To?: string[] } };
}

interface MailHogList {
  items?: MailHogMessage[];
}

function uniqueEmail(): string {
  return `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.test`;
}

async function registerViaApi(
  request: APIRequestContext,
  data: { email: string; password: string; name: string },
): Promise<void> {
  const res = await request.post(`${API}/auth/register`, {
    data: { ...data, captchaToken: 'dev' },
  });
  if (!res.ok()) {
    throw new Error(`register failed: ${res.status()} ${await res.text()}`);
  }
}

// MailHog отдаёт MIME-тело письма как есть. Шаблоны уходят в quoted-printable:
// "=" кодируется как "=3D", а длинные строки разорваны мягким переносом "=\r\n".
// Без декодирования ссылка обрезается на первом "=" (token=3D...) и /reset
// отвечает "ссылка недействительна".
function decodeQuotedPrintable(raw: string): string {
  return raw
    .replace(/=\r?\n/g, '')
    .replace(/=([0-9a-f]{2})/gi, (_match, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    );
}

// Ссылки в письмах абсолютные (NEXT_PUBLIC_SITE_URL), а e2e играет на baseURL
// Playwright: оставляем только path+query, иначе уйдём на другой origin.
// Regex может поймать и относительный path (если письмо пришло без origin).
function toLocalPath(url: string): string {
  if (url.startsWith('/')) return url;
  const parsed = new URL(url);
  return `${parsed.pathname}${parsed.search}`;
}

async function requireMailHog(): Promise<void> {
  let reachable = false;
  try {
    const res = await fetch(`${MAILHOG}/messages?limit=1`);
    reachable = res.ok;
  } catch {
    reachable = false;
  }
  test.skip(!reachable, `MailHog недоступен (${MAILHOG}) — сценарий с письмом пропущен`);
}

// Код из письма email-fallback'а подтверждения телефона. Шаблон содержит и
// текстовую часть («Код подтверждения телефона: 123456»), и HTML — ищем обе.
async function fetchEmailCode(emailTo: string): Promise<string> {
  for (let i = 0; i < 30; i++) {
    const res = await fetch(`${MAILHOG}/messages?limit=50`);
    const data = (await res.json()) as MailHogList;
    for (const item of data.items ?? []) {
      if (!item.Content.Headers.To?.some((to) => to.includes(emailTo))) continue;
      const body = decodeQuotedPrintable(item.Content.Body);
      const fromText = /Код подтверждения телефона:\s*(\d{6})/.exec(body);
      if (fromText) return fromText[1]!;
      const fromHtml = /letter-spacing:4px[^>]*>(\d{6})</.exec(body);
      if (fromHtml) return fromHtml[1]!;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`код подтверждения телефона для ${emailTo} не пришёл за 30с`);
}

async function fetchEmailLink(emailTo: string, urlMatcher: RegExp): Promise<string> {
  for (let i = 0; i < 30; i++) {
    const res = await fetch(`${MAILHOG}/messages?limit=50`);
    const data = (await res.json()) as MailHogList;
    const item = (data.items ?? []).find((m) =>
      m.Content.Headers.To?.some((to) => to.includes(emailTo)),
    );
    if (item) {
      const match = urlMatcher.exec(decodeQuotedPrintable(item.Content.Body));
      if (match) return match[0];
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`письмо со ссылкой ${urlMatcher} для ${emailTo} не пришло за 30с`);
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
  await requireMailHog();
  const email = uniqueEmail();
  const password = 'password-12345';

  await page.goto('/register');
  await page.getByLabel('Email').fill(email);
  // В форме поле подписано «Имя» (messages/ru.json → auth.register.name).
  await page.getByLabel('Имя').fill('E2E User');
  await page.getByLabel('Пароль', { exact: true }).fill(password);
  await solveCaptcha(page);
  await page.getByRole('button', { name: 'Зарегистрироваться' }).click();
  await expect(page.getByText('Проверьте почту')).toBeVisible();

  const verifyLink = await fetchEmailLink(email, /\/verify-email\?token=[^\s"<]+/);
  await page.goto(toLocalPath(verifyLink));
  await page.getByRole('button', { name: 'Подтвердить email' }).click();
  await expect(page.getByText('Email подтверждён')).toBeVisible();

  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  // exact: иначе подстрока «пароль» матчит ещё и кнопку «Показать пароль».
  await page.getByLabel('Пароль', { exact: true }).fill(password);
  await solveCaptcha(page);
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.waitForURL('**/me');
  await expect(page.getByRole('heading', { name: 'Личный кабинет' })).toBeVisible();
  // Имя есть и в меню пользователя в шапке, поэтому ищем именно заголовок карточки.
  await expect(page.getByRole('heading', { name: 'E2E User' })).toBeVisible();
});

test('forgot → reset → новый пароль работает', async ({ page, request }) => {
  await requireMailHog();
  const email = uniqueEmail();
  await registerViaApi(request, { email, password: 'old-password-1', name: 'E2E' });
  // подтверждать email не обязательно — forgot работает на любом существующем

  await page.goto('/forgot');
  await page.getByLabel('Email').fill(email);
  await solveCaptcha(page);
  await page.getByRole('button', { name: 'Отправить ссылку' }).click();
  await expect(page.getByText('Письмо отправлено')).toBeVisible();

  const resetLink = await fetchEmailLink(email, /\/reset\?token=[^\s"<]+/);
  await page.goto(toLocalPath(resetLink));
  await page.getByLabel('Новый пароль').fill('new-password-9');
  await page.getByLabel('Повторите пароль').fill('new-password-9');
  await page.getByRole('button', { name: 'Сохранить пароль' }).click();
  await expect(page.getByText('Пароль обновлён')).toBeVisible();

  const newLogin = await request.post(`${API}/auth/login`, {
    data: { email, password: 'new-password-9', captchaToken: 'dev' },
  });
  expect(newLogin.status()).toBe(200);
  const oldLogin = await request.post(`${API}/auth/login`, {
    data: { email, password: 'old-password-1', captchaToken: 'dev' },
  });
  expect(oldLogin.status()).toBe(401);
});

test('phone-verify: WhatsApp → email-fallback → код из письма → verified', async ({
  page,
  request,
}) => {
  // whatsapp-mock (infra/) принимает сообщения, но не отдаёт их: эндпоинта
  // /messages нет. Поэтому OTP читаем из email-fallback'а («Не приходит код?
  // Получить по email»). Fallback доступен только при подтверждённом email —
  // сначала верифицируем адрес по ссылке из письма.
  test.setTimeout(180_000);
  await requireMailHog();

  const email = uniqueEmail();
  await registerViaApi(request, { email, password: 'pw-12345678', name: 'E2E Phone' });
  const verifyLink = await fetchEmailLink(email, /\/verify-email\?token=[^\s"<]+/);
  const verifyToken = new URL(verifyLink, 'http://localhost').searchParams.get('token') ?? '';
  const verifyRes = await request.post(`${API}/auth/email/verify`, {
    data: { token: verifyToken },
  });
  expect(verifyRes.ok()).toBeTruthy();

  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Пароль', { exact: true }).fill('pw-12345678');
  await solveCaptcha(page);
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.waitForURL('**/me');

  await page.goto('/verify-phone');
  const phone = `+7928${Math.floor(1_000_000 + Math.random() * 9_000_000)}`;
  await page.getByLabel('Телефон').fill(phone);
  await page.getByRole('button', { name: 'Получить код' }).click();
  await expect(page.getByRole('heading', { name: 'Введите код' })).toBeVisible();

  // Повторная отправка (и переключение на email) разрешена только после
  // PHONE_OTP_RESEND_COOLDOWN_SECONDS (в dev 60с) — ждём счётчик в UI.
  await expect(page.getByText(/Повторная отправка через/)).toBeHidden({ timeout: 75_000 });
  await page.getByRole('button', { name: /Получить по email/ }).click();
  await expect(page.getByText(/на вашу почту/)).toBeVisible();

  const code = await fetchEmailCode(email);
  for (let i = 0; i < code.length; i++) {
    await page.getByLabel(`Цифра ${i + 1} из 6`).fill(code[i]!);
  }
  await expect(page.getByText('Телефон подтверждён')).toBeVisible();
});
