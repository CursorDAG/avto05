'use client';

import {
  Button,
  CaptchaWidget,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Logo,
} from '@avto05/ui';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';


interface LoginFormProps {
  reason: string | null;
}

export function LoginForm({ reason }: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaValue, setCaptchaValue] = useState(0);
  const [captchaResetKey, setCaptchaResetKey] = useState(0);
  const [error, setError] = useState<string | null>(
    reason === 'forbidden' ? 'Недостаточно прав для админки.' : null,
  );
  const [pending, setPending] = useState(false);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password, captchaToken, captchaValue }),
      });
      if (res.ok) {
        router.replace('/');
        router.refresh();
        return;
      }
      const body = (await res.json().catch(() => null)) as { detail?: string } | null;
      setError(body?.detail ?? 'Не удалось войти.');
      // API гасит токен капчи на любой проверке — повторная попытка требует нового.
      setCaptchaResetKey((key) => key + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error');
      setCaptchaResetKey((key) => key + 1);
    } finally {
      setPending(false);
    }
  };

  return (
    <Card className="w-full max-w-md shadow-md">
      <CardHeader className="items-center">
        <Logo width={140} />
        <CardTitle className="mt-2">Вход в админку</CardTitle>
        <CardDescription>Только модераторы и администраторы.</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor="login-email" className="text-neutral-700">
              Email
            </label>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={pending}
            />
          </div>
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor="login-password" className="text-neutral-700">
              Пароль
            </label>
            <Input
              id="login-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={pending}
            />
          </div>
          <CaptchaWidget
            apiUrl="/api"
            resetKey={captchaResetKey}
            onToken={setCaptchaToken}
            onValue={setCaptchaValue}
          />
          {error ? (
            <p
              role="alert"
              className="rounded-sm border border-danger/30 bg-danger/10 p-3 text-xs text-danger"
            >
              {error}
            </p>
          ) : null}
          <Button type="submit" disabled={pending || !captchaToken} fullWidth>
            {pending ? 'Проверка...' : 'Войти'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
