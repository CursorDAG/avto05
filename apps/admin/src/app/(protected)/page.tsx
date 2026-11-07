import Link from 'next/link';

import { apiFetch } from '@/lib/api-client';
import { requireSession } from '@/lib/session';

interface ModerationStats {
  pending: number;
  approvedToday: number;
  rejectedToday: number;
  avgModerationTimeMinutes: number;
}

interface QueueItem {
  id: string;
  shortId: string;
  title: string;
  price: string;
  status: 'SUBMITTED' | 'NEEDS_HUMAN';
  fraudScore: number | null;
  createdAt: string;
  author: { email: string; role: string };
}

interface QueueResponse {
  items: QueueItem[];
  total: number;
}

interface ConfigListResponse {
  items: Array<{ key: string; value: unknown }>;
}

async function loadStats(): Promise<ModerationStats | null> {
  const res = await apiFetch('/admin/moderation/stats');
  if (!res.ok) return null;
  return (await res.json()) as ModerationStats;
}

async function loadQueuePreview(): Promise<QueueResponse> {
  const res = await apiFetch('/admin/moderation/queue?limit=5');
  if (!res.ok) return { items: [], total: 0 };
  return (await res.json()) as QueueResponse;
}

async function loadPremoderationEnabled(): Promise<boolean | null> {
  const res = await apiFetch('/admin/config');
  if (!res.ok) return null;
  const body = (await res.json()) as ConfigListResponse;
  const entry = body.items.find((item) => item.key === 'moderation.listingsRequireApproval');
  return entry ? entry.value === true : null;
}

const STATUS_LABEL: Record<QueueItem['status'], string> = {
  SUBMITTED: 'Новое',
  NEEDS_HUMAN: 'Антифрод',
};

function riskClass(score: number | null): string {
  if (score === null) return 'bg-neutral-100 text-neutral-600';
  if (score >= 70) return 'bg-danger-100 text-danger-800';
  if (score >= 40) return 'bg-warning-100 text-warning-800';
  return 'bg-success-100 text-success-800';
}

export default async function DashboardPage() {
  const session = await requireSession();
  const canConfigure = session.role === 'ADMIN' || session.role === 'SUPERADMIN';

  const [stats, queue, premoderationEnabled] = await Promise.all([
    loadStats(),
    loadQueuePreview(),
    loadPremoderationEnabled(),
  ]);

  const pending = stats?.pending ?? queue.total;

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h2 className="text-2xl font-bold text-neutral-900">
          {canConfigure ? 'Дашборд' : 'Кабинет модератора'}
        </h2>
        <p className="mt-1 text-sm text-neutral-500">
          {canConfigure
            ? 'Состояние модерации и быстрые переходы в разделы.'
            : 'Главное — очередь объявлений на проверку. Всё остальное ниже.'}
        </p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-sm border border-brand-red-200 bg-brand-red-50 p-5 sm:col-span-2">
          <p className="text-sm font-medium text-brand-red-700">Объявлений на проверке</p>
          <div className="mt-1 flex flex-wrap items-end gap-4">
            <span className="text-4xl font-bold tabular-nums text-brand-red-700">{pending}</span>
            <Link
              href="/moderation"
              className="rounded-sm bg-brand-red-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-red-600"
            >
              Проверить объявления
            </Link>
          </div>
          <p className="mt-3 text-xs text-brand-red-700/80">
            {premoderationEnabled === false
              ? 'Премодерация выключена — новые объявления публикуются сразу.'
              : premoderationEnabled === true
                ? 'Премодерация включена — новые объявления ждут решения.'
                : 'Статус премодерации недоступен.'}
          </p>
        </div>

        <StatCard label="Одобрено сегодня" value={stats?.approvedToday ?? 0} />
        <StatCard label="Отклонено сегодня" value={stats?.rejectedToday ?? 0} />
        <StatCard
          label="Среднее время проверки"
          value={stats ? `${stats.avgModerationTimeMinutes} мин` : '—'}
        />
        <StatCard
          label="Проверено сегодня"
          value={(stats?.approvedToday ?? 0) + (stats?.rejectedToday ?? 0)}
        />
      </section>

      {premoderationEnabled === false ? (
        <section className="rounded-sm border border-warning-200 bg-warning-50 p-4 text-sm text-warning-900">
          <p className="font-medium">Проверка объявлений сейчас не включена</p>
          <p className="mt-1 text-warning-800">
            Объявления публикуются сразу после отправки, поэтому очередь пуста.{' '}
            {canConfigure ? (
              <>
                Включить премодерацию можно в{' '}
                <Link href="/config" className="font-medium underline">
                  Конфигурации
                </Link>{' '}
                — ключ <code className="font-mono text-xs">moderation.listingsRequireApproval</code>.
              </>
            ) : (
              'Включить её может администратор в разделе «Конфигурация».'
            )}
          </p>
        </section>
      ) : null}

      <section className="rounded-sm border border-neutral-200 bg-white">
        <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-neutral-100 px-4 py-3">
          <h3 className="text-base font-semibold text-neutral-900">Последние поступления в очередь</h3>
          <Link href="/moderation" className="text-sm font-medium text-brand-red-600 hover:underline">
            Вся очередь
          </Link>
        </header>
        {queue.items.length === 0 ? (
          <p className="p-4 text-sm text-neutral-500">
            Пока нечего проверять.{' '}
            {premoderationEnabled ? 'Новые объявления появятся здесь после отправки.' : null}
          </p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {queue.items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <span className="rounded-sm bg-neutral-100 px-2 py-0.5 text-xs text-neutral-600">
                  {STATUS_LABEL[item.status] ?? item.status}
                </span>
                <span className="min-w-0 flex-1 truncate font-medium text-neutral-900">
                  {item.title}
                </span>
                <span className="tabular-nums text-neutral-700">
                  {Number(item.price).toLocaleString('ru-RU')} ₽
                </span>
                <span className={`rounded-sm px-2 py-0.5 text-xs ${riskClass(item.fraudScore)}`}>
                  риск {item.fraudScore ?? 0}
                </span>
                <Link
                  href="/moderation"
                  className="text-xs font-medium text-brand-red-600 hover:underline"
                >
                  Проверить
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {canConfigure ? (
        <section className="flex flex-wrap gap-3">
          <QuickLink href="/users" label="Пользователи" />
          <QuickLink href="/tariffs" label="Тарифы" />
          <QuickLink href="/config" label="Конфигурация" />
          <QuickLink href="/fraud" label="Жалобы антифрода" />
        </section>
      ) : null}
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-sm border border-neutral-200 bg-white p-4">
      <p className="text-xs uppercase tracking-wide text-neutral-500">{label}</p>
      <p className="mt-2 text-3xl font-bold tabular-nums text-neutral-900">{value}</p>
    </div>
  );
}

function QuickLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="rounded-sm border border-neutral-200 bg-white px-4 py-2 text-sm text-neutral-700 hover:bg-neutral-100"
    >
      {label}
    </Link>
  );
}
