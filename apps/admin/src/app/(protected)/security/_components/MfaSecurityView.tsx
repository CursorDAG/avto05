'use client';

import { useState, type FormEvent } from 'react';

export interface MfaStatus {
  enabled: boolean;
  enabledAt: string | null;
  recoveryCodesLeft: number;
}

interface SetupData {
  secret: string;
  otpauthUrl: string;
}

interface ErrorBody {
  code?: string;
  title?: string;
}

const ERROR_TEXT: Record<string, string> = {
  mfa_invalid: 'Неверный код. Проверьте время на телефоне и попробуйте снова.',
  mfa_already_enabled: 'MFA уже включена.',
  mfa_setup_not_started: 'Сначала начните настройку.',
  mfa_not_enabled: 'MFA не включена.',
  invalid_credentials: 'Неверный пароль.',
  rate_limited: 'Слишком много попыток. Подождите несколько минут.',
  mfa_failed: 'Не удалось выполнить запрос. Попробуйте ещё раз.',
};

function describeError(body: unknown): string {
  const code =
    typeof body === 'object' && body !== null && 'code' in body
      ? String((body as ErrorBody).code)
      : '';
  return ERROR_TEXT[code] ?? 'Не удалось выполнить запрос. Попробуйте ещё раз.';
}

async function call(
  path: string,
  init?: RequestInit,
): Promise<{ ok: boolean; body: unknown }> {
  const res = await fetch(`/api/mfa/${path}`, { cache: 'no-store', ...init });
  const body: unknown = await res.json().catch(() => null);
  return { ok: res.ok, body };
}

export function MfaSecurityView({
  initialStatus,
  email,
  role,
}: {
  initialStatus: MfaStatus;
  email: string;
  role: string;
}) {
  const [status, setStatus] = useState<MfaStatus>(initialStatus);
  const [setup, setSetup] = useState<SetupData | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function refreshStatus(): Promise<void> {
    const res = await call('status');
    if (res.ok) setStatus(res.body as MfaStatus);
  }

  async function startSetup(): Promise<void> {
    setBusy(true);
    setError(null);
    setRecoveryCodes(null);
    const res = await call('setup', { method: 'POST' });
    setBusy(false);
    if (!res.ok) {
      setError(describeError(res.body));
      return;
    }
    setSetup(res.body as SetupData);
  }

  async function enable(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const res = await call('enable', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: code.trim() }),
    });
    setBusy(false);
    if (!res.ok) {
      setError(describeError(res.body));
      return;
    }
    const body = res.body as { recoveryCodes?: string[] };
    setRecoveryCodes(body.recoveryCodes ?? []);
    setSetup(null);
    setCode('');
    await refreshStatus();
  }

  async function disable(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const res = await call('disable', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password, code: code.trim() }),
    });
    setBusy(false);
    if (!res.ok) {
      setError(describeError(res.body));
      return;
    }
    setPassword('');
    setCode('');
    setRecoveryCodes(null);
    setStatus({ enabled: false, enabledAt: null, recoveryCodesLeft: 0 });
  }

  async function copyRecoveryCodes(): Promise<void> {
    if (!recoveryCodes) return;
    try {
      await navigator.clipboard.writeText(recoveryCodes.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard может быть запрещён политикой браузера */
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-sm border border-neutral-200 bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold text-neutral-900">
            Двухфакторная аутентификация (TOTP)
          </h3>
          <p className="mt-1 text-sm text-neutral-500">
            {email} · роль {role}
          </p>
        </div>
        <span
          className={`rounded-sm px-2 py-0.5 text-xs font-medium ${
            status.enabled
              ? 'bg-success-100 text-success-800'
              : 'bg-warning-100 text-warning-800'
          }`}
        >
          {status.enabled ? 'Включена' : 'Выключена'}
        </span>
      </div>

      {status.enabled ? (
        <p className="text-sm text-neutral-600">
          {status.enabledAt
            ? `Подключена ${new Date(status.enabledAt).toLocaleString('ru-RU')}. `
            : ''}
          Резервных кодов осталось: {status.recoveryCodesLeft}.
        </p>
      ) : (
        <p className="text-sm text-neutral-600">
          Пока MFA не включена, смена ролей недоступна: API требует второй фактор.
          Подойдёт любое TOTP-приложение (Google Authenticator, 1Password, Aegis).
        </p>
      )}

      {error ? (
        <p role="alert" className="rounded-sm bg-danger-50 px-3 py-2 text-sm text-danger-800">
          {error}
        </p>
      ) : null}

      {recoveryCodes ? (
        <div className="rounded-sm border border-warning-200 bg-warning-50 p-4">
          <p className="text-sm font-medium text-warning-900">
            Сохраните резервные коды — они показываются один раз.
          </p>
          <ul className="mt-2 grid grid-cols-2 gap-1 font-mono text-sm text-neutral-800 sm:grid-cols-5">
            {recoveryCodes.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <button
            type="button"
            onClick={copyRecoveryCodes}
            className="mt-3 rounded-sm border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-800 hover:bg-neutral-100"
          >
            {copied ? 'Скопировано' : 'Скопировать коды'}
          </button>
        </div>
      ) : null}

      {!status.enabled && !setup ? (
        <button
          type="button"
          onClick={startSetup}
          disabled={busy}
          className="self-start rounded-sm bg-brand-red-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-red-600 disabled:opacity-60"
        >
          {busy ? 'Готовим секрет…' : 'Начать настройку'}
        </button>
      ) : null}

      {setup ? (
        <div className="flex flex-col gap-3 rounded-sm border border-neutral-200 bg-neutral-50 p-4">
          <p className="text-sm text-neutral-700">
            1. Добавьте секрет в приложение-аутентификатор вручную (QR-кода нет —
            это отдельная задача с зависимостью на генератор):
          </p>
          <code className="select-all break-all rounded-sm border border-neutral-200 bg-white px-3 py-2 font-mono text-sm">
            {setup.secret}
          </code>
          <p className="text-xs text-neutral-500">
            Ссылка для приложений, умеющих открывать otpauth:{' '}
            <a href={setup.otpauthUrl} className="break-all text-brand-red-600 hover:underline">
              otpauth://…
            </a>
          </p>
          <form onSubmit={enable} className="flex flex-wrap items-center gap-2">
            <label htmlFor="mfa-enable-code" className="text-sm text-neutral-700">
              2. Код из приложения
            </label>
            <input
              id="mfa-enable-code"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              placeholder="123456"
              className="h-9 w-28 rounded-sm border border-neutral-200 px-2 text-sm tabular-nums"
            />
            <button
              type="submit"
              disabled={busy || code.length !== 6}
              className="rounded-sm bg-brand-red-500 px-3 py-2 text-sm font-medium text-white hover:bg-brand-red-600 disabled:opacity-60"
            >
              Включить MFA
            </button>
          </form>
        </div>
      ) : null}

      {status.enabled ? (
        <form
          onSubmit={disable}
          className="flex flex-col gap-2 border-t border-neutral-100 pt-4"
        >
          <p className="text-sm text-neutral-700">
            Отключение требует пароль и текущий код (или резервный код).
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
              placeholder="Пароль"
              aria-label="Пароль"
              className="h-9 w-44 rounded-sm border border-neutral-200 px-2 text-sm"
            />
            <input
              value={code}
              onChange={(event) => setCode(event.target.value.trim().slice(0, 20))}
              autoComplete="one-time-code"
              required
              placeholder="Код или XXXX-XXXX"
              aria-label="Код MFA"
              className="h-9 w-40 rounded-sm border border-neutral-200 px-2 text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded-sm border border-danger-300 px-3 py-2 text-sm font-medium text-danger-800 hover:bg-danger-50 disabled:opacity-60"
            >
              Отключить MFA
            </button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
