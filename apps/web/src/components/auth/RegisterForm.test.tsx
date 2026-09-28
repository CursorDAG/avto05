import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import { RegisterForm } from './RegisterForm';

vi.mock('@/lib/api/auth', () => ({
  authApi: {
    register: vi.fn(),
  },
}));

vi.mock('@/lib/recently-viewed/useRecentlyViewed', () => ({
  syncLocalRecentlyViewedToServer: vi.fn(),
}));

import { authApi } from '@/lib/api/auth';
import { syncLocalRecentlyViewedToServer } from '@/lib/recently-viewed/useRecentlyViewed';

const registerMock = vi.mocked(authApi.register);
const syncMock = vi.mocked(syncLocalRecentlyViewedToServer);

beforeEach(() => {
  registerMock.mockReset();
  syncMock.mockReset();
  syncMock.mockResolvedValue(null);
});

function getSubmitButton(): HTMLButtonElement {
  const buttons = screen.getAllByRole<HTMLButtonElement>('button');
  const submit = buttons.find((b) => b.type === 'submit');
  if (!submit) throw new Error('submit button not found');
  return submit;
}

function getInput(name: string): HTMLInputElement {
  const el = document.querySelector<HTMLInputElement>(`input[name="${name}"]`);
  if (!el) throw new Error(`input[name="${name}"] not found`);
  return el;
}

async function fillAndSubmit(): Promise<void> {
  const user = userEvent.setup();
  await user.type(getInput('email'), 'a@b.ru');
  await user.type(getInput('name'), 'Тест');
  await user.type(getInput('password'), 'password123');
  const widget = screen.getByTestId('captcha-widget');
  await waitFor(() => expect(widget).toHaveAttribute('data-state', 'ready'));
  const slider = screen.getByRole('slider', { name: /положение фрагмента/i });
  fireEvent.change(slider, { target: { value: '120' } });
  fireEvent.keyDown(slider, { key: 'Enter' });
  await waitFor(() => expect(widget).toHaveAttribute('data-state', 'valid'));
  await user.click(getSubmitButton());
}

describe('RegisterForm', () => {
  it('кнопка submit дизейблена пока нет captcha-токена', () => {
    render(<RegisterForm />);
    expect(getSubmitButton()).toBeDisabled();
  });

  it('после успешной регистрации один раз вызывает syncLocalRecentlyViewedToServer', async () => {
    registerMock.mockResolvedValueOnce({ userId: 'u', emailVerificationRequired: true });
    render(<RegisterForm />);
    await fillAndSubmit();
    await waitFor(() => {
      expect(registerMock).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(syncMock).toHaveBeenCalledTimes(1);
    });
  });

  it('ошибка sync не блокирует переход в success-стейт (checkInbox)', async () => {
    registerMock.mockResolvedValueOnce({ userId: 'u', emailVerificationRequired: true });
    syncMock.mockRejectedValueOnce(new Error('network down'));
    render(<RegisterForm />);
    await fillAndSubmit();
    await waitFor(() => {
      expect(syncMock).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText('Проверьте почту')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('sync вызывается после register и не до', async () => {
    const order: string[] = [];
    registerMock.mockImplementationOnce(async () => {
      order.push('register');
      return { userId: 'u', emailVerificationRequired: true };
    });
    syncMock.mockImplementationOnce(async () => {
      order.push('sync');
      return null;
    });
    render(<RegisterForm />);
    await fillAndSubmit();
    await waitFor(() => {
      expect(order).toEqual(['register', 'sync']);
    });
  });

  it('если register падает с ошибкой — sync не вызывается', async () => {
    const apiErr = Object.assign(new Error('bad'), {
      problem: { type: '', title: 'bad', status: 409, code: 'email_taken' },
      code: 'email_taken',
      status: 409,
      name: 'ApiError',
    });
    Object.setPrototypeOf(apiErr, (await import('@/lib/api/client')).ApiError.prototype);
    registerMock.mockRejectedValueOnce(apiErr);
    render(<RegisterForm />);
    await fillAndSubmit();
    await waitFor(() => {
      expect(registerMock).toHaveBeenCalledTimes(1);
    });
    expect(syncMock).not.toHaveBeenCalled();
  });
});
