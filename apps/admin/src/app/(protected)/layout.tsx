import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { Sidebar } from '@/components/layout/Sidebar';
import { adminAllowedRoles, readSession } from '@/lib/session';

export default async function ProtectedLayout({ children }: { children: ReactNode }) {
  const session = await readSession();
  if (!session) {
    redirect('/login');
  }
  if (!adminAllowedRoles.includes(session.role)) {
    redirect('/login?reason=forbidden');
  }

  const role = session.role as 'MODERATOR' | 'ADMIN' | 'SUPERADMIN';

  return (
    <div className="admin-shell-grid">
      <Sidebar userEmail={session.email} userRole={role} />
      <div className="flex min-h-dvh flex-col">
        <header className="flex h-16 items-center border-b border-neutral-200 bg-white px-6">
          <h1 className="text-lg font-semibold text-neutral-900">Avto05 Admin</h1>
        </header>
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
