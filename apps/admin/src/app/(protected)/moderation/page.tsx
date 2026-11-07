// Проверка объявлений: очередь SUBMITTED (премодерация) + NEEDS_HUMAN (антифрод).
// Данные и решения — через API /admin/moderation/*, авторизация через apiFetch.
// Сортировка на стороне API: сначала самый высокий fraud-score.
import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { apiFetch } from '@/lib/api-client';
import { publicEnv } from '@/lib/env';
import { requireSession } from '@/lib/session';

interface ScoreSignal {
  code: string;
  weight: number;
}

interface QueueItem {
  id: string;
  shortId: string;
  title: string;
  price: string;
  status: string;
  kind: string;
  fraudScore: number | null;
  createdAt: string;
  author: {
    email: string;
    role: string;
    verifiedPhones: Array<{ phone: string }>;
  };
  thumbnail: string | null;
  scoreSignals: ScoreSignal[];
}

interface QueueResponse {
  items: QueueItem[];
  total: number;
  counts?: Record<string, number>;
}

interface StatsResponse {
  pending: number;
  approvedToday: number;
  rejectedToday: number;
  avgModerationTimeMinutes: number;
}

type QueueStatus = 'all' | 'SUBMITTED' | 'NEEDS_HUMAN';

const PAGE_SIZE = 20;

const STATUS_LABEL: Record<string, string> = {
  SUBMITTED: 'Новое',
  NEEDS_HUMAN: 'Антифрод',
};

const TABS: ReadonlyArray<{ key: QueueStatus; label: string }> = [
  { key: 'all', label: 'Все' },
  { key: 'SUBMITTED', label: 'Новые' },
  { key: 'NEEDS_HUMAN', label: 'Антифрод' },
];

// Человеческие подписи сигналов антифрода (веса — в scoring.ts worker'а).
const SIGNAL_LABEL: Record<string, string> = {
  NEW_USER_UNDER_24H: 'Новый аккаунт (<24 ч)',
  DUPLICATE_PHOTO: 'Дубль фото',
  DUPLICATE_TEXT: 'Дубль текста',
  BLACKLIST_HIT: 'Блэклист',
  MULTI_ACCOUNT_FP: 'Мульти-аккаунт',
  CONTACT_SHARED_HISTORY: 'Общие контакты в чатах',
};

const SITE_URL = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '');

function siteUrl(path: string): string {
  return path.startsWith('http') ? path : `${SITE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
}

function riskClass(score: number | null): string {
  if (score === null) return 'bg-neutral-100 text-neutral-600';
  if (score >= 70) return 'bg-danger-100 text-danger-800';
  if (score >= 40) return 'bg-warning-100 text-warning-800';
  return 'bg-success-100 text-success-800';
}

// Возврат после approve/reject: только внутренние пути, иначе — открытый редирект.
function safeBack(raw: string): string {
  return raw.startsWith('/') && !raw.startsWith('//') ? raw : '/moderation';
}

function withDone(back: string, outcome: 'approved' | 'rejected' | 'error'): string {
  return `${back}${back.includes('?') ? '&' : '?'}done=${outcome}`;
}

function queueHref(status: QueueStatus, offset: number): string {
  const params = new URLSearchParams();
  if (status !== 'all') params.set('status', status);
  if (offset > 0) params.set('offset', String(offset));
  const qs = params.toString();
  return qs ? `/moderation?${qs}` : '/moderation';
}

async function loadQueue(status: QueueStatus, offset: number): Promise<QueueResponse> {
  const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
  if (status !== 'all') params.set('status', status);
  const res = await apiFetch(`/admin/moderation/queue?${params.toString()}`);
  if (!res.ok) return { items: [], total: 0 };
  return (await res.json()) as QueueResponse;
}

async function loadStats(): Promise<StatsResponse | null> {
  const res = await apiFetch('/admin/moderation/stats');
  if (!res.ok) return null;
  return (await res.json()) as StatsResponse;
}

async function loadPremoderationEnabled(): Promise<boolean | null> {
  const res = await apiFetch('/admin/config');
  if (!res.ok) return null;
  const body = (await res.json()) as { items: Array<{ key: string; value: unknown }> };
  const entry = body.items.find((item) => item.key === 'moderation.listingsRequireApproval');
  return entry ? entry.value === true : null;
}

async function approve(formData: FormData): Promise<void> {
  'use server';
  await requireSession();
  const id = String(formData.get('id') ?? '');
  const back = safeBack(String(formData.get('back') ?? '/moderation'));
  if (!id) return;
  const res = await apiFetch(`/admin/moderation/${encodeURIComponent(id)}/approve`, {
    method: 'POST',
    json: {},
  });
  revalidatePath('/moderation');
  revalidatePath('/');
  redirect(withDone(back, res.ok ? 'approved' : 'error'));
}

async function reject(formData: FormData): Promise<void> {
  'use server';
  await requireSession();
  const id = String(formData.get('id') ?? '');
  const reason = String(formData.get('reason') ?? '').trim();
  const back = safeBack(String(formData.get('back') ?? '/moderation'));
  if (!id || !reason) return;
  const res = await apiFetch(`/admin/moderation/${encodeURIComponent(id)}/reject`, {
    method: 'POST',
    json: { reason },
  });
  revalidatePath('/moderation');
  revalidatePath('/');
  redirect(withDone(back, res.ok ? 'rejected' : 'error'));
}

async function setPremoderation(formData: FormData): Promise<void> {
  'use server';
  const session = await requireSession();
  if (session.role !== 'ADMIN' && session.role !== 'SUPERADMIN') return;
  const enabled = formData.get('enabled') === 'true';
  await apiFetch('/admin/config', {
    method: 'PATCH',
    json: { entries: [{ key: 'moderation.listingsRequireApproval', value: enabled }] },
  });
  revalidatePath('/moderation');
  revalidatePath('/');
}

export default async function ModerationPage(props: {
  searchParams: Promise<{ status?: string; done?: string; offset?: string }>;
}) {
  const session = await requireSession();
  const sp = await props.searchParams;
  const activeStatus: QueueStatus = TABS.find((tab) => tab.key === sp.status)?.key ?? 'all';
  const offset = Math.max(0, Number.parseInt(sp.offset ?? '0', 10) || 0);
  const canConfigure = session.role === 'ADMIN' || session.role === 'SUPERADMIN';

  const [queue, stats, premoderationEnabled] = await Promise.all([
    loadQueue(activeStatus, offset),
    loadStats(),
    loadPremoderationEnabled(),
  ]);

  const counts = {
    all: (queue.counts?.SUBMITTED ?? 0) + (queue.counts?.NEEDS_HUMAN ?? 0),
    SUBMITTED: queue.counts?.SUBMITTED ?? 0,
    NEEDS_HUMAN: queue.counts?.NEEDS_HUMAN ?? 0,
  };
  const backUrl = queueHref(activeStatus, offset);
  const hasPrev = offset > 0;
  const hasNext = offset + queue.items.length < queue.total;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-neutral-900">Проверка объявлений</h2>
          <p className="mt-1 text-sm text-neutral-500">
            {stats
              ? `В очереди: ${stats.pending} · одобрено сегодня: ${stats.approvedToday} · отклонено сегодня: ${stats.rejectedToday} · среднее время проверки: ${stats.avgModerationTimeMinutes} мин`
              : 'Статистика недоступна.'}
          </p>
        </div>
        <Link
          href="/moderation"
          className="rounded-sm border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-100"
        >
          Обновить
        </Link>
      </header>

      {sp.done === 'approved' ? (
        <p className="rounded-sm border border-success-200 bg-success-50 px-4 py-3 text-sm text-success-800">
          Объявление опубликовано.
        </p>
      ) : null}
      {sp.done === 'rejected' ? (
        <p className="rounded-sm border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-900">
          Объявление отклонено. Автор увидит причину.
        </p>
      ) : null}
      {sp.done === 'error' ? (
        <p className="rounded-sm border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-800">
          Не удалось применить решение. Проверьте статус объявления и повторите.
        </p>
      ) : null}

      {premoderationEnabled === false ? (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-warning-200 bg-warning-50 px-4 py-3 text-sm">
          <p className="text-warning-900">
            <span className="font-medium">Премодерация выключена.</span> Новые объявления
            публикуются сразу, в очередь попадают только сработавшие антифрод-сигналы.
            {canConfigure ? '' : ' Включить проверку может администратор.'}
          </p>
          {canConfigure ? (
            <form action={setPremoderation}>
              <input type="hidden" name="enabled" value="true" />
              <button
                type="submit"
                className="rounded-sm bg-brand-red-500 px-3 py-2 text-sm font-medium text-white hover:bg-brand-red-600"
              >
                Включить премодерацию
              </button>
            </form>
          ) : null}
        </section>
      ) : null}

      {premoderationEnabled === true ? (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-success-200 bg-success-50 px-4 py-3 text-sm text-success-800">
          <p>
            <span className="font-medium">Премодерация включена.</span> Новые объявления
            попадают в эту очередь до публикации.
          </p>
          {canConfigure ? (
            <form action={setPremoderation}>
              <input type="hidden" name="enabled" value="false" />
              <button
                type="submit"
                className="rounded-sm border border-success-300 bg-white px-3 py-2 text-sm text-success-800"
              >
                Выключить
              </button>
            </form>
          ) : null}
        </section>
      ) : null}

      <section className="rounded-sm border border-neutral-200 bg-white px-4 py-3 text-sm text-neutral-700">
        <span className="font-medium text-neutral-900">Флаг «риск»</span> — оценка антифрода
        от 0 до 100: чем выше, тем подозрительнее объявление. Высокий риск (≥70) проверяйте
        первым; он складывается из сигналов: дубли фото/текста, блэклист, мульти-аккаунт,
        новый аккаунт, общие контакты в чатах. Сигналы показаны под объявлением.
        Риск выше порога (по умолчанию 60) переводит объявление в статус «Антифрод».
      </section>

      <nav className="flex flex-wrap gap-2" aria-label="Фильтр очереди">
        {TABS.map((tab) => (
          <Link
            key={tab.key}
            href={queueHref(tab.key, 0)}
            className={
              tab.key === activeStatus
                ? 'rounded-sm bg-brand-red-500 px-3 py-1.5 text-sm text-white'
                : 'rounded-sm border border-neutral-200 bg-white px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-100'
            }
          >
            {tab.label} <span className="tabular-nums opacity-70">{counts[tab.key]}</span>
          </Link>
        ))}
      </nav>

      {queue.items.length === 0 ? (
        <div className="rounded-sm border border-neutral-200 bg-white p-6 text-sm text-neutral-600">
          <p className="font-medium text-neutral-900">Очередь пуста</p>
          <p className="mt-1">
            {activeStatus === 'all'
              ? 'Сейчас нет объявлений, ожидающих решения.'
              : 'В этом фильтре объявлений нет.'}{' '}
            {premoderationEnabled === false
              ? 'Премодерация выключена — новые объявления публикуются сразу.'
              : null}
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Link href="/listings" className="font-medium text-brand-red-600 hover:underline">
              Все объявления
            </Link>
            {canConfigure && premoderationEnabled === false ? (
              <Link href="/config" className="font-medium text-brand-red-600 hover:underline">
                Настроить модерацию
              </Link>
            ) : null}
          </div>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {queue.items.map((item) => {
            const thumb = item.thumbnail ? siteUrl(item.thumbnail) : null;
            const publicUrl = `${SITE_URL}/listing/${item.shortId}`;
            return (
              <li
                key={item.id}
                className="flex flex-col gap-4 rounded-sm border border-neutral-200 bg-white p-4 lg:flex-row"
              >
                {thumb ? (
                  <a href={publicUrl} target="_blank" rel="noreferrer" className="shrink-0 self-start">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={thumb}
                      alt={item.title}
                      width={192}
                      height={144}
                      loading="lazy"
                      className="rounded-sm border border-neutral-100 object-cover"
                    />
                  </a>
                ) : (
                  <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-sm border border-dashed border-neutral-200 text-xs text-neutral-400">
                    Без фото
                  </div>
                )}

                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="min-w-0 text-base font-semibold text-neutral-900">
                      {item.title}
                    </h3>
                    <span className="rounded-sm bg-neutral-100 px-2 py-0.5 text-xs text-neutral-600">
                      {STATUS_LABEL[item.status] ?? item.status}
                    </span>
                    <span
                      className={`rounded-sm px-2 py-0.5 text-xs font-medium ${riskClass(item.fraudScore)}`}
                    >
                      риск {item.fraudScore ?? 0}
                    </span>
                  </div>

                  {item.scoreSignals.length > 0 ? (
                    <ul className="flex flex-wrap gap-1" aria-label="Сигналы антифрода">
                      {item.scoreSignals.map((signal) => (
                        <li
                          key={signal.code}
                          className="rounded-sm border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-xs text-neutral-600"
                          title={`Вес сигнала: ${signal.weight}`}
                        >
                          {SIGNAL_LABEL[signal.code] ?? signal.code} +{signal.weight}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-neutral-400">
                      Сигналов нет — скоринг ещё не прогонялся.
                    </p>
                  )}

                  <p className="text-sm text-neutral-700">
                    <span className="font-semibold tabular-nums">
                      {Number(item.price).toLocaleString('ru-RU')} ₽
                    </span>
                    {' · '}
                    {item.kind === 'VEHICLE' ? 'авто' : item.kind === 'PART' ? 'запчасть' : 'колёса'}
                    {' · '}
                    {item.shortId}
                  </p>

                  <p className="text-sm text-neutral-700">
                    {item.author.email}
                    {item.author.verifiedPhones[0] ? ` · ${item.author.verifiedPhones[0].phone}` : ''}
                  </p>

                  <p className="text-xs text-neutral-500">
                    Создано {new Date(item.createdAt).toLocaleString('ru-RU')} ·{' '}
                    <a
                      href={publicUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-brand-red-600 hover:underline"
                    >
                      открыть на сайте ↗
                    </a>
                  </p>

                  <div className="mt-1 flex flex-wrap items-start gap-3">
                    <form action={approve}>
                      <input type="hidden" name="id" value={item.id} />
                      <input type="hidden" name="back" value={backUrl} />
                      <button
                        type="submit"
                        className="rounded-sm bg-brand-red-500 px-3 py-2 text-sm font-medium text-white hover:bg-brand-red-600"
                      >
                        Одобрить и опубликовать
                      </button>
                    </form>
                    <form action={reject} className="flex flex-1 flex-wrap items-start gap-2">
                      <input type="hidden" name="id" value={item.id} />
                      <input type="hidden" name="back" value={backUrl} />
                      <label className="sr-only" htmlFor={`reason-${item.id}`}>
                        Причина отклонения
                      </label>
                      <input
                        id={`reason-${item.id}`}
                        name="reason"
                        required
                        maxLength={1000}
                        placeholder="Причина отклонения (увидит автор)"
                        className="h-9 min-w-0 flex-1 rounded-sm border border-neutral-200 px-2 text-sm"
                      />
                      <button
                        type="submit"
                        className="rounded-sm border border-neutral-300 px-3 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-100"
                      >
                        Отклонить
                      </button>
                    </form>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {queue.total > PAGE_SIZE ? (
        <nav className="flex items-center justify-between text-sm" aria-label="Страницы очереди">
          <span className="text-neutral-500">
            Показано {offset + 1}–{offset + queue.items.length} из {queue.total}
          </span>
          <div className="flex gap-2">
            {hasPrev ? (
              <Link
                href={queueHref(activeStatus, Math.max(0, offset - PAGE_SIZE))}
                className="rounded-sm border border-neutral-200 bg-white px-3 py-1.5 text-neutral-700 hover:bg-neutral-100"
              >
                ← Назад
              </Link>
            ) : null}
            {hasNext ? (
              <Link
                href={queueHref(activeStatus, offset + PAGE_SIZE)}
                className="rounded-sm border border-neutral-200 bg-white px-3 py-1.5 text-neutral-700 hover:bg-neutral-100"
              >
                Вперёд →
              </Link>
            ) : null}
          </div>
        </nav>
      ) : null}
    </div>
  );
}
