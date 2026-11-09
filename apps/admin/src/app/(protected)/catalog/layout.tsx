import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { requireSession } from '@/lib/session';

// Каталог — зона ADMIN/SUPERADMIN: модератору здесь делать нечего (API на запись
// тоже отвечает 403). Скрытого пункта в навигации мало — прямой URL надо закрыть.
export default async function CatalogLayout({ children }: { children: ReactNode }) {
  const session = await requireSession();
  if (session.role === 'MODERATOR') redirect('/');
  return <>{children}</>;
}
