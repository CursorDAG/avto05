import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { MobileNav, Sidebar, type AdminRole } from '@/components/layout/Sidebar';
import { apiFetch } from '@/lib/api-client';
import { adminAllowedRoles, readSession } from '@/lib/session';

// Счётчик очереди в навигации: модератор должен видеть объём работы
// с любой страницы админки, а не только на /moderation.
async function loadPendingCount(): Promise<number> {
  const res = await apiFetch('/admin/moderation/stats');
  if (!res.ok) return 0;
  const body = (await res.json().catch(() => null)) as { pending?: number } | null;
  return typeof body?.pending === 'number' ? body.pending : 0;
}

const ROLE_LABEL: Record<AdminRole, string> = {
  MODERATOR: 'Модератор',
  ADMIN: 'Администратор',
  SUPERADMIN: 'Суперадмин',
};

export default async function ProtectedLayout({ children }: { children: ReactNode }) {
  const session = await readSession();
  if (!session) {
    redirect('/login');
  }
  if (!adminAllowedRoles.includes(session.role)) {
    redirect('/login?reason=forbidden');
  }

  const role = session.role as AdminRole;
  const pendingCount = await loadPendingCount();

  return (
    <div className="admin-shell-grid">
      <Sidebar userEmail={session.email} userRole={role} pendingCount={pendingCount} />
      <div className="flex min-h-dvh flex-col">
        <header className="flex h-16 items-center gap-3 border-b border-neutral-200 bg-white px-6">
          <h1 className="text-lg font-semibold text-neutral-900">Avto05 Admin</h1>
          <span className="ml-auto hidden text-xs text-neutral-500 sm:inline">
            {session.email} · {ROLE_LABEL[role]}
          </span>
        </header>
        <main className="flex-1 p-6">
          <MobileNav userRole={role} pendingCount={pendingCount} />
          {children}
        </main>
      </div>
    </div>
  );
}
