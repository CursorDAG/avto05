// [phase-2.5 #2] Через apiFetch.
import { revalidatePath } from 'next/cache';

import { apiFetch } from '@/lib/api-client';
import { requireSession } from '@/lib/session';

interface ReviewItem {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  targetUserId: string;
  rating: number;
  text: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  type: 'BUYER_TO_SELLER' | 'SELLER_TO_BUYER';
  createdAt: string;
  conversationId: string | null;
}

interface ListResponse {
  items: ReviewItem[];
  page: { nextCursor: string | null; limit: number };
}

async function loadQueue(status: 'PENDING' | 'APPROVED' | 'REJECTED'): Promise<ListResponse> {
  const res = await apiFetch(`/mod/reviews?status=${status}&limit=50`);
  if (!res.ok) {
    return { items: [], page: { nextCursor: null, limit: 0 } };
  }
  return (await res.json()) as ListResponse;
}

async function decisionAction(formData: FormData): Promise<void> {
  'use server';
  await requireSession();
  const id = String(formData.get('id') ?? '');
  const action = String(formData.get('action') ?? '');
  if (!id || (action !== 'approve' && action !== 'reject')) return;
  const reason = String(formData.get('reason') ?? '');
  const json = action === 'reject' ? { reason: reason || 'нарушает правила' } : {};
  await apiFetch(`/mod/reviews/${encodeURIComponent(id)}/${action}`, {
    method: 'POST',
    json,
  });
  revalidatePath('/reviews');
}

export default async function ReviewsModerationPage(props: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireSession();
  const sp = await props.searchParams;
  const status = (sp.status === 'APPROVED' || sp.status === 'REJECTED'
    ? sp.status
    : 'PENDING') as 'PENDING' | 'APPROVED' | 'REJECTED';

  const queue = await loadQueue(status);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-baseline justify-between">
        <h2 className="text-2xl font-bold text-neutral-900">Отзывы — модерация</h2>
        <nav className="flex gap-2 text-sm">
          {(['PENDING', 'APPROVED', 'REJECTED'] as const).map((s) => (
            <a
              key={s}
              href={`?status=${s}`}
              className={
                s === status
                  ? 'rounded bg-brand-red-500 px-3 py-1 text-white'
                  : 'rounded border border-neutral-200 px-3 py-1 text-neutral-700'
              }
            >
              {s === 'PENDING' ? 'В очереди' : s === 'APPROVED' ? 'Одобрены' : 'Отклонены'}
            </a>
          ))}
        </nav>
      </header>

      {queue.items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-neutral-200 bg-neutral-50 p-6 text-center text-sm text-neutral-500">
          Очередь пуста.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {queue.items.map((r) => (
            <li
              key={r.id}
              className="rounded-lg border border-neutral-200 bg-white p-4 shadow-sm"
            >
              <div className="flex flex-wrap items-baseline gap-3 text-sm">
                <span className="font-semibold text-neutral-900">{r.authorName}</span>
                <span className="text-amber-600">{'★'.repeat(r.rating)}</span>
                <span className="text-neutral-500">→ user:{r.targetUserId}</span>
                <span className="text-xs text-neutral-400">
                  {new Date(r.createdAt).toLocaleString('ru-RU')}
                </span>
                <span className="text-xs uppercase tracking-wider text-neutral-500">{r.type}</span>
              </div>
              <p className="mt-2 whitespace-pre-line text-sm text-neutral-700">{r.text}</p>
              {status === 'PENDING' ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <form action={decisionAction}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="action" value="approve" />
                    <button
                      type="submit"
                      className="rounded bg-brand-red-500 px-3 py-1.5 text-sm font-medium text-white"
                    >
                      Одобрить
                    </button>
                  </form>
                  <form action={decisionAction} className="flex items-center gap-2">
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="action" value="reject" />
                    <input
                      name="reason"
                      placeholder="Причина отказа"
                      className="h-8 rounded border border-neutral-200 px-2 text-sm"
                    />
                    <button
                      type="submit"
                      className="rounded bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white"
                    >
                      Отклонить
                    </button>
                  </form>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
