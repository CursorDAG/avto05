import type { Metadata } from 'next';

import { NotificationPreferencesView } from '@/components/notifications/NotificationPreferencesView';

export const metadata: Metadata = {
  title: 'Уведомления',
  alternates: { canonical: '/me/notification-preferences' },
  robots: { index: false, follow: false },
};

export default function NotificationPreferencesPage() {
  return <NotificationPreferencesView />;
}
