import { describe, expect, it } from 'vitest';

import { renderEmailVerification, renderPasswordReset } from '../../src/modules/mailer/templates/index.js';

describe('email templates', () => {
  it('экранирует HTML в имени', () => {
    const t = renderEmailVerification({
      name: '<script>alert(1)</script>',
      verifyUrl: 'https://avto05.ru/auth/verify?token=abc',
    });
    expect(t.html).not.toContain('<script>alert(1)</script>');
    expect(t.html).toContain('&lt;script&gt;');
  });

  it('подставляет URL в html и text', () => {
    const url = 'https://avto05.ru/auth/verify?token=xyz';
    const t = renderEmailVerification({ name: 'Иван', verifyUrl: url });
    expect(t.html).toContain(url);
    expect(t.text).toContain(url);
  });

  it('reset-шаблон содержит ссылку и срок действия', () => {
    const t = renderPasswordReset({ name: '', resetUrl: 'https://avto05.ru/auth/reset?token=q' });
    expect(t.subject).toMatch(/Сброс пароля/);
    expect(t.html).toContain('https://avto05.ru/auth/reset?token=q');
    expect(t.text).toMatch(/1 час/);
  });
});
