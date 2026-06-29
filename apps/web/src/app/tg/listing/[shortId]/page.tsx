import type { Metadata } from 'next';

import { TelegramListingView } from '../../_components/TelegramListingView';

interface PageProps {
  params: Promise<{ shortId: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { shortId } = await params;
  return {
    title: `Объявление ${shortId}`,
    robots: { index: false, follow: false },
  };
}

export default async function TelegramListingPage({ params }: PageProps) {
  const { shortId } = await params;
  return <TelegramListingView shortId={shortId} />;
}
