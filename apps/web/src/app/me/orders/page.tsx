import type { Metadata } from 'next';

import { OrdersView } from '@/components/billing/OrdersView';

export const metadata: Metadata = {
  title: 'История платежей',
  alternates: { canonical: '/me/orders' },
  robots: { index: false, follow: false },
};

export default function OrdersPage() {
  return <OrdersView />;
}
