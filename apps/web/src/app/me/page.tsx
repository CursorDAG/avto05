import type { Metadata } from 'next';

import { MeView } from '@/components/me/MeView';

export const metadata: Metadata = {
  title: 'Личный кабинет',
  alternates: { canonical: '/me' },
  robots: { index: false, follow: false },
};

export default function MePage() {
  return <MeView />;
}
