import { expect } from 'vitest';

import { http } from './http.js';
import type { TestApp } from './test-app.js';

export interface RegisteredUser {
  userId: string;
  email: string;
  password: string;
  accessToken: string;
  refreshToken: string;
}

let counter = 0;
export function uniqueEmail(prefix = 'user'): string {
  counter += 1;
  return `${prefix}-${Date.now()}-${counter}@test.local`;
}

export const TEST_PASSWORD = 'StrongP@ssw0rd-1';
export const TEST_CAPTCHA = 'dev-token';

/** Регистрирует юзера, верифицирует email через токен из письма, возвращает пару токенов login. */
export async function registerAndVerify(
  ctx: TestApp,
  emailOverride?: string,
  passwordOverride?: string,
): Promise<RegisteredUser> {
  const email = emailOverride ?? uniqueEmail();
  const password = passwordOverride ?? TEST_PASSWORD;

  const reg = await http<{ accessToken: string; refreshToken: string; user: { id: string } }>(
    ctx.fastify,
    'POST',
    '/v1/auth/register',
    { body: { email, password, name: 'Tester', captchaToken: TEST_CAPTCHA } },
  );
  expect(reg.status, `register failed: ${JSON.stringify(reg.body)}`).toBe(201);

  const verifyMail = await ctx.mailbox.waitForMail(email, 'email-verification');
  expect(verifyMail, 'verify email not received').toBeDefined();
  const token = ctx.mailbox.extractToken(verifyMail!);

  const verify = await http(ctx.fastify, 'POST', '/v1/auth/email/verify', {
    body: { token },
  });
  expect(verify.status, `verify failed: ${JSON.stringify(verify.body)}`).toBe(200);

  // Перезапрашиваем login чтобы получить свежие токены с обновлённым emailVerifiedAt
  const login = await http<{ accessToken: string; refreshToken: string; user: { id: string } }>(
    ctx.fastify,
    'POST',
    '/v1/auth/login',
    { body: { email, password, captchaToken: TEST_CAPTCHA } },
  );
  expect(login.status, `login failed: ${JSON.stringify(login.body)}`).toBe(200);

  return {
    userId: login.body.user.id,
    email,
    password,
    accessToken: login.body.accessToken,
    refreshToken: login.body.refreshToken,
  };
}
