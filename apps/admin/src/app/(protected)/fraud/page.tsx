// [track-K] Admin UI — Жалобы антифрода (FraudReport).
// [phase-2.5 #2] Через apiFetch (Authorization: Bearer + retry-on-401).
import { revalidatePath } from 'next/cache';

import { apiFetch } from '@/lib/api-client';
import { requireSession } from '@/lib/session';

interface ReportItem {
  id: string;
  type: 'PHOTO_DUPLICATE' | 'TEXT_DUPLICATE' | 'MULTI_ACCOUNT' | 'BLACKLIST_HIT' | 'HIGH_SCORE';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  payload: Record<string, unknown>;
  listingId: string | null;
  userId: string | null;
  status: 'OPEN' | 'IN_REVIEW' | 'RESOLVED' | 'DISMISSED';
  createdAt: string;
  resolvedAt: string | null;
}

interface ListResponse {
  items: ReportItem[];
  page: { nextCursor: string | null; limit: number };
}

const TYPE_LABELS: Record<ReportItem['type'], string> = {
  PHOTO_DUPLICATE: 'Дубль фото',
  TEXT_DUPLICATE: 'Дубль описания',
  MULTI_ACCOUNT: 'Мульти-аккаунт',
  BLACKLIST_HIT: 'Блэклист',
  HIGH_SCORE: 'Высокий score',
};

const SEVERITY_COLORS: Record<ReportItem['severity'], string> = {
  LOW: 'bg-neutral-100 text-neutral-700',
  MEDIUM: 'bg-warning-100 text-warning-800',
  HIGH: 'bg-warning-200 text-warning-900',
  CRITICAL: 'bg-danger-100 text-danger-800',
};

async function loadList(status: ReportItem['status']): Promise<ListResponse> {
  const qs = new URLSearchParams({ status, limit: '50' });
  const res = await apiFetch(`/admin/fraud-reports?${qs.toString()}`);
  if (!res.ok) return { items: [], page: { nextCursor: null, limit: 0 } };
  return (await res.json()) as ListResponse;
}

async function resolveAction(formData: FormData): Promise<void> {
  'use server';
  await requireSession();
  const id = String(formData.get('id') ?? '');
  const status = String(formData.get('status') ?? '');
  const note = String(formData.get('note') ?? '').trim();
  if (!id || (status !== 'RESOLVED' && status !== 'DISMISSED')) return;
  await apiFetch(`/admin/fraud-reports/${encodeURIComponent(id)}/resolve`, {
    method: 'POST',
    json: { status, note: note || undefined },
  });
  revalidatePath('/fraud');
}

export default async function FraudReportsPage(props: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireSession();
  const sp = await props.searchParams;
  const status = (
    ['OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED'].includes(sp.status ?? '') ? sp.status : 'OPEN'
  ) as ReportItem['status'];

  const queue = await loadList(status);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-baseline justify-between">
        <h2 className="text-2xl font-bold text-neutral-900">Жалобы антифрода</h2>
        <nav className="flex gap-2 text-sm">
          {(['OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED'] as const).map((s) => (
            <a
              key={s}
              href={`?status=${s}`}
              className={
                s === status
                  ? 'rounded-sm bg-brand-red-500 px-3 py-1 text-white'
                  : 'rounded-sm border border-neutral-200 px-3 py-1 text-neutral-700'
              }
            >
              {s}
            </a>
          ))}
        </nav>
      </header>

      <div className="overflow-hidden rounded-sm border border-neutral-200 bg-white">
        {queue.items.length === 0 ? (
          <div className="p-6 text-sm text-neutral-500">
            Очередь пуста. Если ожидали записи — проверьте JWT-мост admin↔API (известный блокер, см.
            HANDOVER-track-K.md).
          </div>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {queue.items.map((report) => (
              <li key={report.id} className="flex flex-col gap-2 p-4">
                <div className="flex items-center gap-3">
                  <span className="rounded-sm bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                    {TYPE_LABELS[report.type]}
                  </span>
                  <span
                    className={`rounded-sm px-2 py-0.5 text-xs font-medium ${SEVERITY_COLORS[report.severity]}`}
                  >
                    {report.severity}
                  </span>
                  <span className="text-xs text-neutral-500">
                    {new Date(report.createdAt).toLocaleString('ru-RU')}
                  </span>
                  {report.listingId ? (
                    <span className="text-xs text-neutral-500">
                      listing: <code className="font-mono">{report.listingId}</code>
                    </span>
                  ) : null}
                  {report.userId ? (
                    <span className="text-xs text-neutral-500">
                      user: <code className="font-mono">{report.userId}</code>
                    </span>
                  ) : null}
                </div>
                <pre className="overflow-x-auto rounded-sm bg-neutral-50 p-2 text-xs text-neutral-700">
                  {JSON.stringify(report.payload, null, 2)}
                </pre>
                {(status === 'OPEN' || status === 'IN_REVIEW') && (
                  <form action={resolveAction} className="flex gap-2">
                    <input type="hidden" name="id" value={report.id} />
                    <input
                      name="note"
                      placeholder="Заметка модератора (опц.)"
                      className="flex-1 h-9 rounded-sm border border-neutral-200 px-3 text-sm"
                    />
                    <button
                      name="status"
                      value="RESOLVED"
                      type="submit"
                      className="h-9 rounded-sm bg-brand-red-500 px-4 text-sm font-medium text-white"
                    >
                      RESOLVED
                    </button>
                    <button
                      name="status"
                      value="DISMISSED"
                      type="submit"
                      className="h-9 rounded-sm border border-neutral-200 px-4 text-sm text-neutral-700"
                    >
                      DISMISSED
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
