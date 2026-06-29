'use client';

import type { TariffDto } from '@avto05/types';
import { Button, Card, CardContent, CardHeader, CardTitle } from '@avto05/ui';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { billingApi } from '@/lib/api/billing';
import { ApiError } from '@/lib/api/client';

const KIND_LABELS: Record<string, string> = {
  BOOST: 'Поднятие',
  TOP: 'Закреп в топе категории',
  PREMIUM: 'Премиум-бейдж + закреп',
  DEALER: 'Дилерский пакет',
};

function formatPrice(rub: number): string {
  return `${rub.toLocaleString('ru-RU')} ₽`;
}

export function TariffsView() {
  const [tariffs, setTariffs] = useState<TariffDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyCode, setBusyCode] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    billingApi
      .listTariffs()
      .then((r) => !cancelled && setTariffs(r.items))
      .catch(() => !cancelled && setError('Не удалось загрузить тарифы.'));
    return () => {
      cancelled = true;
    };
  }, []);

  async function buy(t: TariffDto): Promise<void> {
    setError(null);
    setBusyCode(t.code);
    try {
      const r = await billingApi.createOrder({ tariffCode: t.code });
      window.location.href = r.paymentUrl;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        window.location.href = `/login?next=${encodeURIComponent('/billing')}`;
        return;
      }
      if (err instanceof ApiError && err.problem.detail) {
        setError(err.problem.detail);
      } else {
        setError('Ошибка при создании заказа.');
      }
    } finally {
      setBusyCode(null);
    }
  }

  return (
    <div className="container-content py-12">
      <h1 className="text-3xl font-bold text-neutral-900">Тарифы и продвижение</h1>
      <p className="mt-2 max-w-2xl text-neutral-600">
        Поднятие, закреп в топе категории и премиум-бейдж — увеличивают просмотры и контакты по
        вашему объявлению. Дилерские пакеты увеличивают лимиты активных объявлений.
      </p>

      {error ? (
        <div className="mt-6 rounded-md border border-danger/30 bg-danger/5 p-4 text-sm text-danger">
          {error}
        </div>
      ) : null}

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {!tariffs
          ? Array.from({ length: 3 }).map((_, i) => (
              <Card key={i} className="animate-pulse">
                <CardHeader>
                  <div className="h-5 w-2/3 rounded bg-neutral-100" />
                </CardHeader>
                <CardContent>
                  <div className="h-4 w-1/3 rounded bg-neutral-100" />
                </CardContent>
              </Card>
            ))
          : tariffs.length === 0
            ? null
            : tariffs.map((t) => (
              <Card key={t.id}>
                <CardHeader>
                  <CardTitle>{t.name}</CardTitle>
                  <div className="text-xs uppercase tracking-wide text-neutral-500">
                    {KIND_LABELS[t.features.kind] ?? t.features.kind}
                  </div>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <div className="text-3xl font-bold tabular-nums text-neutral-900">
                    {formatPrice(t.priceRub)}
                  </div>
                  {t.durationDays ? (
                    <div className="text-sm text-neutral-500">
                      на {t.durationDays} {pluralizeDays(t.durationDays)}
                    </div>
                  ) : null}
                  <Button
                    onClick={() => void buy(t)}
                    disabled={busyCode === t.code}
                  >
                    {busyCode === t.code ? 'Создаём заказ…' : 'Купить'}
                  </Button>
                </CardContent>
              </Card>
            ))}
      </div>

      {tariffs && tariffs.length === 0 ? (
        <div className="mt-8 rounded-lg border border-neutral-200 bg-neutral-50 px-6 py-10 text-center">
          <p className="text-base font-medium text-neutral-900">
            Платные опции пока недоступны.
          </p>
          <p className="mt-2 text-sm text-neutral-600">
            Сейчас все объявления публикуются бесплатно. Тарифы продвижения откроем чуть позже —
            следите за обновлениями.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button asChild variant="primary">
              <Link href="/listing/new">Разместить объявление</Link>
            </Button>
            <Button asChild variant="ghost">
              <Link href="/search">Перейти к поиску</Link>
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function pluralizeDays(n: number): string {
  const last = n % 10;
  const lastTwo = n % 100;
  if (lastTwo >= 11 && lastTwo <= 14) return 'дней';
  if (last === 1) return 'день';
  if (last >= 2 && last <= 4) return 'дня';
  return 'дней';
}
