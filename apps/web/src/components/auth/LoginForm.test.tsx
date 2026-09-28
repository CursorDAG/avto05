import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import { LoginForm } from './LoginForm';

vi.mock('@/lib/api/auth', () => ({
  authApi: {
    login: vi.fn(),
  },
}));

vi.mock('@/lib/recently-viewed/useRecentlyViewed', () => ({
  syncLocalRecentlyViewedToServer: vi.fn(),
}));

import { authApi } from '@/lib/api/auth';
import { syncLocalRecentlyViewedToServer } from '@/lib/recently-viewed/useRecentlyViewed';

const loginMock = vi.mocked(authApi.login);
const syncMock = vi.mocked(syncLocalRecentlyViewedToServer);

async function completeCaptcha(): Promise<void> {
  const widget = screen.getByTestId('captcha-widget');
  await waitFor(() => expect(widget).toHaveAttribute('data-state', 'ready'));
  const slider = screen.getByRole('slider', { name: /положение фрагмента/i });
  fireEvent.change(slider, { target: { value: '120' } });
  fireEvent.keyDown(slider, { key: 'Enter' });
  await waitFor(() => expect(widget).toHaveAttribute('data-state', 'valid'));
}

beforeEach(() => {
  loginMock.mockReset();
  syncMock.mockReset();
  syncMock.mockResolvedValue(null);
});

describe('LoginForm', () => {
  it('кнопка submit дизейблена пока нет captcha-токена', () => {
    render(<LoginForm />);
    const btn = screen.getByRole('button', { name: /войти/i });
    expect(btn).toBeDisabled();
  });

  it('после slider captcha и валидного ввода — вызывает authApi.login', async () => {
    loginMock.mockResolvedValueOnce({ accessToken: 't', refreshToken: 'r', expiresIn: 900, user: {} as never });
    const user = userEvent.setup();
    render(<LoginForm />);
    await user.type(screen.getByLabelText('Email'), 'a@b.ru');
    await user.type(screen.getByLabelText('Пароль'), 'password123');
    await completeCaptcha();
    await user.click(screen.getByRole('button', { name: /войти/i }));
    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith({
        email: 'a@b.ru',
        password: 'password123',
        captchaToken: 'test-captcha-token',
      });
    });
  });

  it('показывает сообщение об ошибке при bad_credentials', async () => {
    const apiErr = Object.assign(new Error('bad'), {
      problem: { type: '', title: 'bad', status: 401, code: 'bad_credentials' },
      code: 'bad_credentials',
      status: 401,
      name: 'ApiError',
    });
    Object.setPrototypeOf(apiErr, (await import('@/lib/api/client')).ApiError.prototype);
    loginMock.mockRejectedValueOnce(apiErr);
    const user = userEvent.setup();
    render(<LoginForm />);
    await user.type(screen.getByLabelText('Email'), 'a@b.ru');
    await user.type(screen.getByLabelText('Пароль'), 'password123');
    await completeCaptcha();
    await user.click(screen.getByRole('button', { name: /войти/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/неверный email/i);
  });

  it('после успешного логина один раз вызывает syncLocalRecentlyViewedToServer', async () => {
    loginMock.mockResolvedValueOnce({ accessToken: 't', refreshToken: 'r', expiresIn: 900, user: {} as never });
    const user = userEvent.setup();
    render(<LoginForm />);
    await user.type(screen.getByLabelText('Email'), 'a@b.ru');
    await user.type(screen.getByLabelText('Пароль'), 'password123');
    await completeCaptcha();
    await user.click(screen.getByRole('button', { name: /войти/i }));
    await waitFor(() => {
      expect(syncMock).toHaveBeenCalledTimes(1);
    });
  });

  it('ошибка sync не блокирует завершение логина', async () => {
    loginMock.mockResolvedValueOnce({ accessToken: 't', refreshToken: 'r', expiresIn: 900, user: {} as never });
    syncMock.mockRejectedValueOnce(new Error('network down'));
    const user = userEvent.setup();
    render(<LoginForm />);
    await user.type(screen.getByLabelText('Email'), 'a@b.ru');
    await user.type(screen.getByLabelText('Пароль'), 'password123');
    await completeCaptcha();
    await user.click(screen.getByRole('button', { name: /войти/i }));
    await waitFor(() => {
      expect(syncMock).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      const btn = screen.getByRole('button', { name: /войти/i });
      expect(btn).not.toBeDisabled();
    });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('sync вызывается после login (после, не до, и без блокирования при rejection)', async () => {
    const order: string[] = [];
    loginMock.mockImplementationOnce(async () => {
      order.push('login');
      return { accessToken: 't', refreshToken: 'r', expiresIn: 900, user: {} as never };
    });
    syncMock.mockImplementationOnce(async () => {
      order.push('sync');
      return null;
    });
    const user = userEvent.setup();
    render(<LoginForm />);
    await user.type(screen.getByLabelText('Email'), 'a@b.ru');
    await user.type(screen.getByLabelText('Пароль'), 'password123');
    await completeCaptcha();
    await user.click(screen.getByRole('button', { name: /войти/i }));
    await waitFor(() => {
      expect(order).toEqual(['login', 'sync']);
    });
  });
});
