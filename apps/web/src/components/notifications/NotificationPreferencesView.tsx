'use client';

import type { NotificationPreferenceDto } from '@avto05/types';
import { Button, Card, CardContent, CardHeader, CardTitle } from '@avto05/ui';
import { useEffect, useMemo, useState } from 'react';

import { ApiError } from '@/lib/api/client';
import { notificationsApi } from '@/lib/api/notifications';
import {
  getCurrentPushSubscription,
  isWebPushSupported,
  subscribeWebPush,
  unsubscribeWebPush,
} from '@/lib/pwa/push';

const EVENT_TYPES = [
  { key: 'NEW_MESSAGE', label: 'Новые сообщения в чате' },
  { key: 'NEW_RESPONSE', label: 'Отклики на ваши объявления' },
  { key: 'NEW_REVIEW', label: 'Новые отзывы' },
  { key: 'LISTING_APPROVED', label: 'Объявление одобрено' },
  { key: 'LISTING_REJECTED', label: 'Объявление отклонено' },
  { key: 'PAYMENT_SUCCESS', label: 'Успешная оплата' },
  { key: 'ORDER_FAILED', label: 'Ошибка платежа' },
] as const;

const CHANNELS = [
  { key: 'EMAIL', label: 'Email' },
  { key: 'PUSH', label: 'Push (web)' },
  { key: 'TELEGRAM', label: 'Telegram' },
] as const;

type Matrix = Record<string, Record<string, boolean>>;

export function NotificationPreferencesView() {
  const [pref, setPref] = useState<NotificationPreferenceDto | null>(null);
  const [matrix, setMatrix] = useState<Matrix>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [telegramLink, setTelegramLink] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    notificationsApi
      .getPreferences()
      .then((p) => {
        if (cancelled) return;
        setPref(p);
        setMatrix(buildInitialMatrix(p));
      })
      .catch((err) => setError(formatError(err)));
    const supported = isWebPushSupported();
    setPushSupported(supported);
    if (supported) {
      void getCurrentPushSubscription().then((sub) => {
        if (cancelled) return;
        setPushSubscribed(Boolean(sub));
      });
    }
    return () => {
      cancelled = true;
    };
  }, []);

  async function toggleMaster(
    field: keyof NotificationPreferenceDto,
    value: boolean,
  ): Promise<void> {
    if (!pref) return;
    setSaving(true);
    setError(null);
    try {
      const next = await notificationsApi.updatePreferences({ [field]: value } as never);
      setPref(next);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setSaving(false);
    }
  }

  function toggleCell(channel: string, eventType: string): void {
    setMatrix((prev) => ({
      ...prev,
      [channel]: { ...(prev[channel] ?? {}), [eventType]: !prev[channel]?.[eventType] },
    }));
  }

  async function saveMatrix(): Promise<void> {
    if (!pref) return;
    setSaving(true);
    setError(null);
    try {
      const next = await notificationsApi.updatePreferences({ channels: matrix as never });
      setPref(next);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setSaving(false);
    }
  }

  async function subscribePush(): Promise<void> {
    setError(null);
    try {
      await subscribeWebPush();
      setPushSubscribed(true);
    } catch (err) {
      setError(formatError(err));
    }
  }

  async function unsubscribePush(): Promise<void> {
    setError(null);
    try {
      await unsubscribeWebPush();
      setPushSubscribed(false);
    } catch (err) {
      setError(formatError(err));
    }
  }

  async function startTelegramLink(): Promise<void> {
    setError(null);
    try {
      const res = await notificationsApi.startTelegramLink();
      setTelegramLink(res.deepLink);
      window.open(res.deepLink, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(formatError(err));
    }
  }

  const cells = useMemo(() => buildCells(matrix), [matrix]);

  if (!pref) {
    return <div className="container-content py-12 text-neutral-500">…</div>;
  }

  return (
    <div className="container-content py-12">
      <h1 className="text-3xl font-bold text-neutral-900">Уведомления</h1>
      <p className="mt-2 text-neutral-600">Выберите, какие события и по каким каналам присылать.</p>

      {error ? (
        <div className="mt-4 rounded-md border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
          {error}
        </div>
      ) : null}

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Каналы</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <ToggleRow
            label="Email"
            value={pref.email}
            onChange={(v) => toggleMaster('email', v)}
            disabled={saving}
          />
          <ToggleRow
            label="Web Push"
            value={pref.push}
            onChange={(v) => toggleMaster('push', v)}
            disabled={saving}
            extra={
              pushSupported ? (
                pushSubscribed ? (
                  <Button variant="ghost" onClick={unsubscribePush}>
                    Отключить браузер
                  </Button>
                ) : (
                  <Button variant="secondary" onClick={subscribePush}>
                    Подключить браузер
                  </Button>
                )
              ) : null
            }
          />
          <ToggleRow
            label="Telegram"
            value={pref.telegram}
            onChange={(v) => toggleMaster('telegram', v)}
            disabled={saving}
            extra={
              !pref.telegramChatId ? (
                <Button variant="secondary" onClick={startTelegramLink}>
                  Подключить Telegram
                </Button>
              ) : (
                <span className="text-sm text-neutral-500">привязан</span>
              )
            }
          />
          {telegramLink ? (
            <p className="text-xs text-neutral-500">
              Если бот не открылся:{' '}
              <a className="underline" href={telegramLink}>
                {telegramLink}
              </a>
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Матрица событий × каналов</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="text-left py-2 px-3 font-semibold text-neutral-700">Событие</th>
                  {CHANNELS.map((c) => (
                    <th key={c.key} className="py-2 px-3 font-semibold text-neutral-700">
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {EVENT_TYPES.map((ev) => (
                  <tr key={ev.key} className="border-t border-neutral-200">
                    <td className="py-2 px-3 text-neutral-800">{ev.label}</td>
                    {CHANNELS.map((c) => (
                      <td key={c.key} className="py-2 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={Boolean(cells[c.key]?.[ev.key])}
                          onChange={() => toggleCell(c.key, ev.key)}
                          aria-label={`${ev.label} — ${c.label}`}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4">
            <Button onClick={saveMatrix} disabled={saving}>
              {saving ? 'Сохранение…' : 'Сохранить матрицу'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ToggleRow(props: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  extra?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-neutral-800">{props.label}</span>
      <div className="flex items-center gap-3">
        {props.extra}
        <input
          type="checkbox"
          aria-label={props.label}
          checked={props.value}
          disabled={props.disabled}
          onChange={(e) => props.onChange(e.target.checked)}
          className="h-5 w-5 cursor-pointer"
        />
      </div>
    </div>
  );
}

function buildInitialMatrix(p: NotificationPreferenceDto): Matrix {
  const ch = p.channels as unknown;
  const out: Matrix = {};
  for (const c of CHANNELS) {
    out[c.key] = {};
    if (ch && typeof ch === 'object') {
      const sub = (ch as Record<string, unknown>)[c.key];
      if (sub && typeof sub === 'object') {
        for (const ev of EVENT_TYPES) {
          out[c.key]![ev.key] = Boolean((sub as Record<string, unknown>)[ev.key]);
        }
      }
    }
  }
  return out;
}

function buildCells(m: Matrix): Matrix {
  return m;
}

function formatError(err: unknown): string {
  if (err instanceof ApiError) return err.problem.title;
  if (err instanceof Error) return err.message;
  return 'Ошибка';
}
