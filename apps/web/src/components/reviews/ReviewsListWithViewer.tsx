'use client';

import type { ReviewDto } from '@avto05/types';
import { useEffect, useState } from 'react';

import { ApiError, apiFetch } from '../../lib/api/client';

import { ReviewsList } from './ReviewsList';

interface Props {
  reviews: ReviewDto[];
  targetUserId: string;
  emptyText?: string;
}

interface AuthMe {
  id: string;
}

export function ReviewsListWithViewer({ reviews, targetUserId, emptyText }: Props) {
  const [viewerId, setViewerId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiFetch<AuthMe>('/auth/me')
      .then((me) => {
        if (!cancelled) setViewerId(me.id);
      })
      .catch((err) => {
        if (!(err instanceof ApiError) || err.status !== 401) {
          // тихо игнорируем — для гостя viewerId остаётся null
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const canReply = viewerId === targetUserId;
  return <ReviewsList reviews={reviews} viewerCanReply={canReply} emptyText={emptyText} />;
}
