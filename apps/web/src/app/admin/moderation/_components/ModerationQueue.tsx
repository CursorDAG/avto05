'use client';

import { useState, useEffect } from 'react';

import { ModerationCard } from './ModerationCard';

interface ListingItem {
  id: string;
  shortId: string;
  title: string;
  price: string;
  year: number | null;
  mileage: number | null;
  fraudScore: number;
  createdAt: string;
  author: {
    id: string;
    email: string;
    role: string;
    verifiedPhones: Array<{ phone: string; verifiedAt: string | null }>;
  };
  thumbnail: string | null;
}

interface QueueResponse {
  items: ListingItem[];
  total: number;
  limit: number;
  offset: number;
}

export function ModerationQueue() {
  const [queue, setQueue] = useState<QueueResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchQueue = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/moderation/queue');
      if (!res.ok) throw new Error('Ошибка загрузки');
      const data = await res.json();
      setQueue(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Неизвестная ошибка');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQueue();
  }, []);

  const handleAction = async () => {
    await fetchQueue();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-neutral-600">Загрузка...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg bg-red-50 p-4 text-red-700">
        {error}
      </div>
    );
  }

  if (!queue || queue.items.length === 0) {
    return (
      <div className="rounded-lg bg-neutral-100 p-8 text-center text-neutral-600">
        Очередь пуста
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="text-sm text-neutral-600">
        Всего в очереди: {queue.total}
      </div>
      {queue.items.map((item) => (
        <ModerationCard
          key={item.id}
          listing={item}
          onAction={handleAction}
        />
      ))}
    </div>
  );
}
