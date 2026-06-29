import type { Metadata } from 'next';

import { ChatView } from '@/components/chat/ChatView';

export const metadata: Metadata = {
  title: 'Диалог',
  robots: { index: false, follow: false },
};

interface Props {
  params: Promise<{ id: string }>;
}

export default async function ConversationPage({ params }: Props) {
  const { id } = await params;
  return <ChatView conversationId={id} />;
}
