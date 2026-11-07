import type { Metadata } from 'next';

import { MyListingsView } from '@/components/me/MyListingsView';

export const metadata: Metadata = {
  title: 'Мои объявления',
  alternates: { canonical: '/me/listings' },
  robots: { index: false, follow: false },
};

export default function MyListingsPage() {
  return <MyListingsView />;
}
