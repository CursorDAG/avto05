import Link from 'next/link';
import { redirect } from 'next/navigation';

import { getServerSession } from '@/lib/auth';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession();

  if (!session?.user) {
    redirect('/login?callbackUrl=/admin');
  }

  if (session.user.role !== 'ADMIN' && session.user.role !== 'MODERATOR') {
    redirect('/');
  }

  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="border-b bg-white">
        <div className="mx-auto max-w-7xl px-4 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-semibold">Админ-панель</h1>
              <p className="text-sm text-neutral-600">{session.user.email}</p>
            </div>
            <nav className="flex gap-4">
              <Link href="/admin/moderation" className="text-sm text-neutral-700 hover:text-neutral-900">
                Модерация
              </Link>
              <Link href="/" className="text-sm text-neutral-700 hover:text-neutral-900">
                На сайт
              </Link>
            </nav>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
