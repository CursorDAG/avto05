import Link from 'next/link';
import type { ReactNode } from 'react';

import { catalogErrorText, catalogOkText } from './messages';

export function Breadcrumbs({ trail }: { trail: ReadonlyArray<{ href?: string; label: string }> }) {
  return (
    <nav
      className="flex flex-wrap items-center gap-1 text-sm text-neutral-500"
      aria-label="Хлебные крошки"
    >
      {trail.map((item, index) => (
        <span key={`${item.label}-${index}`} className="flex items-center gap-1">
          {index > 0 ? <span aria-hidden>→</span> : null}
          {item.href ? (
            <Link href={item.href} className="hover:text-brand-red-600 hover:underline">
              {item.label}
            </Link>
          ) : (
            <span className="text-neutral-900">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function Flash({ ok, error }: { ok?: string; error?: string }) {
  if (!ok && !error) return null;
  return (
    <p
      role={error ? 'alert' : 'status'}
      className={
        error
          ? 'rounded-sm border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-800'
          : 'rounded-sm border border-success-200 bg-success-50 px-3 py-2 text-sm text-success-800'
      }
    >
      {error ? catalogErrorText(error) : ok ? catalogOkText(ok) : null}
    </p>
  );
}

export function ListFooter({
  total,
  limit,
  offset,
  prevHref,
  nextHref,
}: {
  total: number;
  limit: number;
  offset: number;
  prevHref: string | null;
  nextHref: string | null;
}) {
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + limit, total);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-neutral-500">
      <span>
        Показано {from}–{to} из {total}
      </span>
      <div className="flex gap-2">
        {prevHref ? (
          <Link
            href={prevHref}
            className="rounded-sm border border-neutral-200 bg-white px-3 py-1.5 text-neutral-700 hover:bg-neutral-100"
          >
            ← Назад
          </Link>
        ) : null}
        {nextHref ? (
          <Link
            href={nextHref}
            className="rounded-sm border border-neutral-200 bg-white px-3 py-1.5 text-neutral-700 hover:bg-neutral-100"
          >
            Вперёд →
          </Link>
        ) : null}
      </div>
    </div>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <section className="rounded-sm border border-neutral-200 bg-white">{children}</section>;
}

export function CreatePanel({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="rounded-sm border border-neutral-200 bg-white">
      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-neutral-900">
        {summary}
      </summary>
      <div className="border-t border-neutral-100 p-4">{children}</div>
    </details>
  );
}

export const inputClass = 'h-9 rounded-sm border border-neutral-200 px-2 text-sm text-neutral-900';
export const labelClass = 'flex min-w-0 flex-col gap-1 text-xs font-medium text-neutral-500';
export const formGridClass = 'grid gap-3 md:grid-cols-2';
export const primaryButtonClass =
  'h-9 rounded-sm bg-brand-red-500 px-4 text-sm font-semibold text-white hover:bg-brand-red-600';
export const secondaryButtonClass =
  'h-9 rounded-sm border border-neutral-200 bg-white px-3 text-sm text-neutral-700 hover:bg-neutral-100';
export const dangerButtonClass =
  'h-9 rounded-sm border border-danger-300 bg-white px-3 text-sm font-medium text-danger-700 hover:bg-danger-50';
export const tableClass = 'w-full text-sm';
export const thClass = 'whitespace-nowrap px-3 py-2 text-left text-xs uppercase text-neutral-500';
export const tdClass = 'px-3 py-2 align-top';
