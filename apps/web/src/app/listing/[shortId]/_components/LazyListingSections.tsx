'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';

// Ниже первого экрана: грузим чанк и данные только при подходе к секции.
const PriceHistorySection = dynamic(
  () => import('@/components/listing/PriceHistorySection').then((m) => m.PriceHistorySection),
  { ssr: false },
);
const RecentlyViewed = dynamic(
  () => import('@/components/recently-viewed/RecentlyViewed').then((m) => m.RecentlyViewed),
  { ssr: false },
);

function useVisible(): [React.Dispatch<React.SetStateAction<HTMLDivElement | null>>, boolean] {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (visible || !node) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '400px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, visible]);

  return [setNode, visible];
}

export function LazyPriceHistory({ listingId }: { listingId: string }) {
  const [setNode, visible] = useVisible();
  return (
    <div ref={setNode} className="min-h-14">
      {visible ? <PriceHistorySection listingId={listingId} /> : null}
    </div>
  );
}

export function LazyRecentlyViewed({ className }: { className?: string }) {
  const [setNode, visible] = useVisible();
  return (
    <div ref={setNode} className={className}>
      {visible ? <RecentlyViewed /> : null}
    </div>
  );
}
