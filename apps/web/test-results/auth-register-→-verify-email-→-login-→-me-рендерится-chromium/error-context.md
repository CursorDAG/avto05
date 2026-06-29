# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: auth.spec.ts >> register → verify email → login → /me рендерится
- Location: e2e\auth.spec.ts:30:5

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.fill: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByLabel('Пароль', { exact: true })

```

# Page snapshot

```yaml
- generic [ref=e1]:
  - generic [ref=e2]:
    - banner [ref=e3]:
      - generic [ref=e4]:
        - link "Avto05.ru" [ref=e5] [cursor=pointer]:
          - /url: /
          - img "Avto05.ru" [ref=e6]:
            - generic [ref=e7]: Avto
            - generic [ref=e9]: "05"
            - generic [ref=e10]: .ru
        - search [ref=e12]:
          - img [ref=e13]
          - searchbox "Марка, модель или регион" [ref=e16]
        - generic [ref=e17]:
          - link "Войти" [ref=e18] [cursor=pointer]:
            - /url: /login
          - link "Разместить объявление" [ref=e19] [cursor=pointer]:
            - /url: /listing/new
    - main [ref=e20]:
      - generic [ref=e22]:
        - link "На главную" [ref=e24] [cursor=pointer]:
          - /url: /
          - img "Avto05.ru" [ref=e25]:
            - generic [ref=e26]: Avto
            - generic [ref=e28]: "05"
            - generic [ref=e29]: .ru
        - generic [ref=e30]:
          - generic [ref=e31]:
            - heading "Регистрация" [level=3] [ref=e32]
            - paragraph [ref=e33]: Создайте аккаунт за минуту
          - generic [ref=e35]:
            - generic [ref=e36]:
              - generic [ref=e37]: Email
              - textbox "Email" [ref=e38]: e2e-1777728581283-kcf7@example.test
            - generic [ref=e39]:
              - generic [ref=e40]: Ваше имя
              - textbox "Ваше имя" [active] [ref=e41]: E2E User
            - generic [ref=e42]:
              - generic [ref=e43]: Пароль
              - generic [ref=e44]:
                - textbox "Пароль Показать пароль Не менее 8 символов" [ref=e45]
                - button "Показать пароль" [ref=e46] [cursor=pointer]:
                  - img [ref=e47]
              - generic [ref=e50]: Не менее 8 символов
            - button "[dev] пропустить капчу" [ref=e51] [cursor=pointer]
            - button "Создать аккаунт" [disabled]
            - paragraph [ref=e52]:
              - text: Уже есть аккаунт?
              - link "Войти" [ref=e53] [cursor=pointer]:
                - /url: /login
    - contentinfo [ref=e54]:
      - generic [ref=e55]:
        - paragraph [ref=e56]: © 2026 Avto05.ru. Все права защищены.
        - navigation "footer" [ref=e57]:
          - list [ref=e58]:
            - listitem [ref=e59]:
              - link "О проекте" [ref=e60] [cursor=pointer]:
                - /url: /about
            - listitem [ref=e61]:
              - link "Правила" [ref=e62] [cursor=pointer]:
                - /url: /rules
            - listitem [ref=e63]:
              - link "Контакты" [ref=e64] [cursor=pointer]:
                - /url: /contacts
            - listitem [ref=e65]:
              - link "Политика конфиденциальности" [ref=e66] [cursor=pointer]:
                - /url: /privacy
  - alert [ref=e67]
```

# Test source

```ts
  1   | import { expect, test } from '@playwright/test';
  2   | 
  3   | // Все три e2e-сценария трека A. Запускать против поднятого dev-стека:
  4   | //   pnpm --filter @avto05/web test:e2e
  5   | // MailHog UI: http://localhost:8025 — оттуда читаем письма с ссылками.
  6   | // whatsapp-mock log: docker compose logs whatsapp-mock — там видны OTP сообщения.
  7   | 
  8   | const API = process.env.E2E_API_URL ?? 'http://localhost:4000/v1';
  9   | const MAILHOG = process.env.E2E_MAILHOG_URL ?? 'http://localhost:8025/api/v2';
  10  | const WA_MOCK = process.env.E2E_WAMOCK_URL ?? 'http://localhost:3030';
  11  | 
  12  | function uniqueEmail(): string {
  13  |   return `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.test`;
  14  | }
  15  | 
  16  | async function fetchLatestEmailLink(emailTo: string, urlMatcher: RegExp): Promise<string> {
  17  |   for (let i = 0; i < 30; i++) {
  18  |     const res = await fetch(`${MAILHOG}/messages?limit=50`);
  19  |     const data = (await res.json()) as { items?: Array<{ Content: { Body: string; Headers: { To?: string[] } } }> };
  20  |     const item = (data.items ?? []).find((m) => m.Content.Headers.To?.some((to) => to.includes(emailTo)));
  21  |     if (item) {
  22  |       const m = urlMatcher.exec(item.Content.Body);
  23  |       if (m) return m[0];
  24  |     }
  25  |     await new Promise((r) => setTimeout(r, 1000));
  26  |   }
  27  |   throw new Error(`mail with link ${urlMatcher} for ${emailTo} not found`);
  28  | }
  29  | 
  30  | test('register → verify email → login → /me рендерится', async ({ page }) => {
  31  |   const email = uniqueEmail();
  32  |   const password = 'password-12345';
  33  | 
  34  |   await page.goto('/register');
  35  |   await page.getByLabel('Email').fill(email);
  36  |   await page.getByLabel('Ваше имя').fill('E2E User');
> 37  |   await page.getByLabel('Пароль', { exact: true }).fill(password);
      |                                                    ^ Error: locator.fill: Test timeout of 30000ms exceeded.
  38  |   await page.getByRole('button', { name: /пропустить капчу/i }).click();
  39  |   await page.getByRole('button', { name: /создать аккаунт/i }).click();
  40  |   await expect(page.getByText(/проверьте почту/i)).toBeVisible();
  41  | 
  42  |   const verifyLink = await fetchLatestEmailLink(email, /https?:\/\/[^\s"<]+\/verify-email\?token=[A-Za-z0-9_-]+/);
  43  |   await page.goto(verifyLink.replace(/^https?:\/\/[^/]+/, ''));
  44  |   await expect(page.getByText(/email подтверждён/i)).toBeVisible();
  45  | 
  46  |   await page.goto('/login');
  47  |   await page.getByLabel('Email').fill(email);
  48  |   await page.getByLabel('Пароль').fill(password);
  49  |   await page.getByRole('button', { name: /пропустить капчу/i }).click();
  50  |   await page.getByRole('button', { name: /войти/i }).click();
  51  |   await page.waitForURL('**/me');
  52  |   await expect(page.getByText('E2E User')).toBeVisible();
  53  | });
  54  | 
  55  | test('forgot → reset → новый пароль работает', async ({ page, request }) => {
  56  |   const email = uniqueEmail();
  57  |   await request.post(`${API}/auth/register`, {
  58  |     data: { email, password: 'old-password-1', name: 'E2E', captchaToken: 'dev' },
  59  |   });
  60  |   // подтверждать email не обязательно — forgot работает на любом существующем
  61  | 
  62  |   await page.goto('/forgot');
  63  |   await page.getByLabel('Email').fill(email);
  64  |   await page.getByRole('button', { name: /пропустить капчу/i }).click();
  65  |   await page.getByRole('button', { name: /отправить ссылку/i }).click();
  66  |   await expect(page.getByText(/письмо отправлено/i)).toBeVisible();
  67  | 
  68  |   const resetLink = await fetchLatestEmailLink(email, /https?:\/\/[^\s"<]+\/reset\?token=[A-Za-z0-9_-]+/);
  69  |   await page.goto(resetLink.replace(/^https?:\/\/[^/]+/, ''));
  70  |   await page.getByLabel('Новый пароль').fill('new-password-9');
  71  |   await page.getByLabel('Повторите пароль').fill('new-password-9');
  72  |   await page.getByRole('button', { name: /сохранить пароль/i }).click();
  73  |   await expect(page.getByText(/пароль обновлён/i)).toBeVisible();
  74  | });
  75  | 
  76  | test('phone-verify полный цикл (WA mock получил → ввести код → verified)', async ({ page, request }) => {
  77  |   const email = uniqueEmail();
  78  |   await request.post(`${API}/auth/register`, {
  79  |     data: { email, password: 'pw-12345678', name: 'E2E Phone', captchaToken: 'dev' },
  80  |   });
  81  |   await page.goto('/login');
  82  |   await page.getByLabel('Email').fill(email);
  83  |   await page.getByLabel('Пароль').fill('pw-12345678');
  84  |   await page.getByRole('button', { name: /пропустить капчу/i }).click();
  85  |   await page.getByRole('button', { name: /войти/i }).click();
  86  |   await page.waitForURL('**/me');
  87  | 
  88  |   await page.goto('/verify-phone');
  89  |   const phone = `+7928${Math.floor(1_000_000 + Math.random() * 9_000_000)}`;
  90  |   await page.getByLabel(/Телефон/i).fill(phone);
  91  |   await page.getByRole('button', { name: /получить код/i }).click();
  92  | 
  93  |   // Достаём OTP из mock-сервера: его /tmp/wa-mock.log — но
  94  |   // для простоты в e2e читаем код из контейнерного лога через побочный API
  95  |   // (этот e2e ожидает что WA_MOCK выставит /messages эндпоинт; иначе
  96  |   // тест помечен как известный pending до пополнения мока — track-A README).
  97  |   const logRes = await request.get(`${WA_MOCK}/messages?phone=${encodeURIComponent(phone)}`);
  98  |   test.skip(!logRes.ok(), 'whatsapp-mock /messages нет — расширь infra/whatsapp-mock');
  99  |   const log = (await logRes.json()) as { last?: { code?: string } };
  100 |   const code = log.last?.code ?? '';
  101 |   test.skip(!code, 'OTP не извлечён из mock-сервера');
  102 | 
  103 |   for (let i = 0; i < code.length; i++) {
  104 |     const cell = page.getByLabel(`Цифра ${i + 1} из 6`);
  105 |     await cell.fill(code[i]!);
  106 |   }
  107 |   await page.getByRole('button', { name: /подтвердить/i }).click();
  108 |   await expect(page.getByText(/телефон подтверждён/i)).toBeVisible();
  109 | });
  110 | 
```