'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { useChatSocket } from './useChatSocket';

import { ApiError } from '@/lib/api/client';
import {
  conversationsApi,
  type ConversationListItem,
} from '@/lib/api/conversations';

export function ConversationList() {
  const [items, setItems] = useState<ConversationListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    conversationsApi
      .list()
      .then((res) => {
        if (!cancelled) setItems(res.items);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          setError('Войдите, чтобы открыть сообщения.');
          return;
        }
        setError('Не удалось загрузить диалоги.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useChatSocket({
    onConversationUpdated: () => {
      conversationsApi.list().then((r) => setItems(r.items)).catch(() => undefined);
    },
    onMessageNew: () => {
      conversationsApi.list().then((r) => setItems(r.items)).catch(() => undefined);
    },
  });

  if (error) {
    return <div className="text-sm text-neutral-600">{error}</div>;
  }
  if (!items) {
    return <div className="text-sm text-neutral-500">Загрузка…</div>;
  }
  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-neutral-200 bg-white p-6 text-sm text-neutral-600">
        Пока ни одного диалога. Откройте объявление и нажмите «Написать продавцу».
      </div>
    );
  }
  return (
    <ul className="flex flex-col divide-y divide-neutral-200 rounded-lg border border-neutral-200 bg-white">
      {items.map((c) => (
        <li key={c.id}>
          <Link
            href={`/messages/${c.id}`}
            className="flex items-center gap-3 px-4 py-3 hover:bg-neutral-50"
          >
            <div className="h-12 w-12 flex-shrink-0 overflow-hidden rounded-md bg-neutral-100">
              {c.listingCoverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={c.listingCoverUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : null}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium text-neutral-900">
                  {c.counterpartName}
                </span>
                {c.unreadCount > 0 ? (
                  <span className="ml-2 inline-flex min-w-[1.5rem] items-center justify-center rounded-full bg-brand-red-500 px-2 py-0.5 text-xs font-medium text-white">
                    {c.unreadCount}
                  </span>
                ) : null}
              </div>
              <div className="truncate text-xs text-neutral-500">{c.listingTitle}</div>
              <div className="truncate text-sm text-neutral-700">
                {c.lastMessagePreview ?? 'Диалог открыт.'}
              </div>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
