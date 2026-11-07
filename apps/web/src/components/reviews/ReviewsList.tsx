import type { ReviewDto } from '@avto05/types';

import { ReviewCard } from './ReviewCard';

interface Props {
  reviews: ReviewDto[];
  emptyText?: string;
  viewerCanReply?: boolean;
  /** id текущего пользователя: нужен, чтобы не показывать «пожаловаться» на свой отзыв. */
  viewerId?: string | null;
}

export function ReviewsList({ reviews, emptyText, viewerCanReply = false, viewerId = null }: Props) {
  if (reviews.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-neutral-200 bg-neutral-50 p-6 text-center text-sm text-neutral-500">
        {emptyText ?? 'Пока нет отзывов.'}
      </div>
    );
  }
  return (
    <ul className="flex flex-col gap-3">
      {reviews.map((r) => (
        <li key={r.id}>
          <ReviewCard review={r} viewerCanReply={viewerCanReply} viewerId={viewerId} />
        </li>
      ))}
    </ul>
  );
}
