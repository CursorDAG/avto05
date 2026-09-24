'use client';

import { useEffect, useState } from 'react';

interface ModerationStats {
  pending: number;
  approvedToday: number;
  rejectedToday: number;
  avgModerationTimeMinutes: number;
}

export function ModerationStats() {
  const [stats, setStats] = useState<ModerationStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await fetch('/api/admin/moderation/stats');
        if (!res.ok) throw new Error('Ошибка загрузки статистики');
        const data = await res.json();
        setStats(data);
      } catch (err) {
        console.error('Stats error:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchStats();
  }, []);

  if (loading || !stats) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="rounded-lg border bg-white p-6 shadow-sm">
            <div className="h-4 w-24 animate-pulse rounded bg-neutral-200" />
            <div className="mt-2 h-8 w-16 animate-pulse rounded bg-neutral-200" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
      <div className="rounded-lg border bg-white p-6 shadow-sm">
        <div className="text-sm text-neutral-600">В очереди</div>
        <div className="mt-2 text-3xl font-semibold text-orange-600">{stats.pending}</div>
      </div>
      <div className="rounded-lg border bg-white p-6 shadow-sm">
        <div className="text-sm text-neutral-600">Одобрено сегодня</div>
        <div className="mt-2 text-3xl font-semibold text-green-600">{stats.approvedToday}</div>
      </div>
      <div className="rounded-lg border bg-white p-6 shadow-sm">
        <div className="text-sm text-neutral-600">Отклонено сегодня</div>
        <div className="mt-2 text-3xl font-semibold text-red-600">{stats.rejectedToday}</div>
      </div>
      <div className="rounded-lg border bg-white p-6 shadow-sm">
        <div className="text-sm text-neutral-600">Среднее время</div>
        <div className="mt-2 text-3xl font-semibold text-blue-600">
          {stats.avgModerationTimeMinutes} <span className="text-base text-neutral-600">мин</span>
        </div>
      </div>
    </div>
  );
}
