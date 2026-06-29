'use client';

import type { OrderDto } from '@avto05/types';
import { Button, Card, CardContent } from '@avto05/ui';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { billingApi } from '@/lib/api/billing';
import { ApiError } from '@/lib/api/client';

const STATUS_LABEL: Record<string, string> = {
  PENDING: 'Ожидает оплаты',
  PAID: 'Оплачен',
  FAILED: 'Не оплачен',
  REFUNDED: 'Возврат',
};

const STATUS_COLOR: Record<string, string> = {
  PENDING: 'text-neutral-500',
  PAID: 'text-success',
  FAILED: 'text-danger',
  REFUNDED: 'text-neutral-500',
};

function formatRub(rub: number): string {
  return `${rub.toLocaleString('ru-RU')} ₽`;
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function OrdersView() {
  const router = useRouter();
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    billingApi
      .myOrders()
      .then((page) => {
        if (cancelled) return;
        setOrders(page.items);
        setCursor(page.page.nextCursor);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace('/login?next=/me/orders');
          return;
        }
        setError('Не удалось загрузить историю платежей.');
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function loadMore(): Promise<void> {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const page = await billingApi.myOrders(cursor);
      setOrders((prev) => [...prev, ...page.items]);
      setCursor(page.page.nextCursor);
    } catch {
      setError('Не удалось загрузить следующую страницу.');
    } finally {
      setLoadingMore(false);
    }
  }

  if (loading) {
    return <div className="container-content py-12 text-neutral-500">…</div>;
  }

  return (
    <div className="container-content py-12">
      <h1 className="text-3xl font-bold text-neutral-900">История платежей</h1>
      {error ? (
        <div className="mt-6 rounded-md border border-danger/30 bg-danger/5 p-4 text-sm text-danger">
          {error}
        </div>
      ) : null}
      {orders.length === 0 ? (
        <p className="mt-6 text-neutral-500">У вас пока нет платежей.</p>
      ) : (
        <div className="mt-6 flex flex-col gap-3">
          {orders.map((o) => (
            <Card key={o.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="flex flex-col gap-1">
                  <div className="text-sm font-semibold text-neutral-900">{o.tariffCode}</div>
                  <div className="text-xs text-neutral-500">
                    {formatDateTime(o.createdAt)} · #{o.id.slice(0, 10)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-base font-bold tabular-nums text-neutral-900">
                    {formatRub(o.amountRub)}
                  </div>
                  <div className={`text-xs ${STATUS_COLOR[o.status] ?? 'text-neutral-500'}`}>
                    {STATUS_LABEL[o.status] ?? o.status}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
          {cursor ? (
            <Button variant="ghost" onClick={() => void loadMore()} disabled={loadingMore}>
              {loadingMore ? 'Загрузка…' : 'Показать ещё'}
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );
}
