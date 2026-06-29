import type { Metadata } from 'next';

import { ConversationList } from '@/components/chat/ConversationList';

export const metadata: Metadata = {
  title: 'Сообщения',
  alternates: { canonical: '/messages' },
  robots: { index: false, follow: false },
};

export default function MessagesPage() {
  return (
    <div className="container-content py-8">
      <h1 className="mb-6 text-2xl font-bold text-neutral-900">Сообщения</h1>
      <ConversationList />
    </div>
  );
}
