import type { Metadata } from 'next';

import { OfflineView } from '@/components/pwa/OfflineView';

export const metadata: Metadata = {
  title: 'Нет соединения',
  robots: { index: false, follow: false },
};

export default function OfflinePage() {
  return <OfflineView />;
}
