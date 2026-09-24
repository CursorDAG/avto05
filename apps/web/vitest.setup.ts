import '@testing-library/jest-dom/vitest';

import { vi } from 'vitest';

const nativeFetch = globalThis.fetch.bind(globalThis);
vi.stubGlobal(
  'fetch',
  vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/__test__/auth/captcha')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({ token: 'test-captcha-token', target: 50, expiresAt: Date.now() + 600_000 }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      );
    }
    return nativeFetch(input, init);
  }),
);

const messages = {
  'auth.common.submitting': 'Отправляем...',
  'auth.common.errorGeneric': 'Что-то пошло не так. Попробуйте ещё раз.',
  'auth.common.errorBadCredentials': 'Неверный email или пароль.',
  'auth.common.errorRateLimited': 'Слишком много попыток. Попробуйте позже.',
  'auth.login.title': 'Вход в Avto05.ru',
  'auth.login.subtitle': 'sub',
  'auth.login.email': 'Email',
  'auth.login.password': 'Пароль',
  'auth.login.submit': 'Войти',
  'auth.login.noAccount': 'Нет аккаунта?',
  'auth.login.register': 'Зарегистрироваться',
  'auth.login.forgot': 'Забыли пароль?',
  'auth.register.title': 'Регистрация',
  'auth.register.subtitle': 'sub',
  'auth.register.email': 'Email',
  'auth.register.name': 'Имя',
  'auth.register.password': 'Пароль',
  'auth.register.passwordHint': 'Минимум 8 символов',
  'auth.register.submit': 'Зарегистрироваться',
  'auth.register.haveAccount': 'Уже есть аккаунт?',
  'auth.register.login': 'Войти',
  'auth.register.checkInboxTitle': 'Проверьте почту',
  'auth.register.checkInbox': 'Мы отправили письмо для подтверждения.',
} as Record<string, string>;

vi.mock('next-intl', () => ({
  useTranslations: (ns: string) => (key: string) => messages[`${ns}.${key}`] ?? key,
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

vi.mock('@/lib/env', () => ({
  publicEnv: {
    NEXT_PUBLIC_API_URL: 'http://localhost:4000/v1',
    NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
  },
}));
