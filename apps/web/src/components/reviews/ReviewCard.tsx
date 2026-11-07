'use client';

import type { ReviewDto } from '@avto05/types';
import { useState } from 'react';


import { ReplyForm } from './ReplyForm';
import { Stars } from './Stars';

import { ReportButton } from '@/components/listing/ReportButton';

interface Props {
  review: ReviewDto;
  viewerCanReply?: boolean;
  viewerId?: string | null;
}

const dateFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

export function ReviewCard({ review: initial, viewerCanReply = false, viewerId = null }: Props) {
  const [review, setReview] = useState(initial);
  const [editing, setEditing] = useState(false);

  const hasReply = Boolean(review.reply);

  return (
    <article className="flex gap-3 rounded-lg border border-neutral-200 bg-white p-4 shadow-xs">
      {review.authorAvatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={review.authorAvatarUrl}
          alt={review.authorName}
          width={40}
          height={40}
          className="h-10 w-10 rounded-full object-cover"
        />
      ) : (
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-neutral-100 text-neutral-500">
          {review.authorName.charAt(0).toUpperCase()}
        </div>
      )}
      <div className="flex-1">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-semibold text-neutral-900">{review.authorName}</span>
          <Stars value={review.rating} size={14} />
          <span className="text-xs text-neutral-500">
            {dateFormatter.format(new Date(review.createdAt))}
          </span>
          <span className="rounded-sm bg-neutral-100 px-2 py-0.5 text-xs text-neutral-600">
            {review.type === 'BUYER_TO_SELLER' ? 'Покупка' : 'Продажа'}
          </span>
          {review.status !== 'APPROVED' ? (
            <span className="rounded-sm bg-brand-red-50 px-2 py-0.5 text-xs text-brand-red-700">
              {review.status === 'PENDING' ? 'на модерации' : 'отклонён'}
            </span>
          ) : null}
        </div>
        <div className="mt-2 whitespace-pre-line text-sm text-neutral-700">{review.text}</div>

        {viewerId && viewerId !== review.authorId ? (
          <div className="mt-2">
            <ReportButton
              targetType="REVIEW"
              targetId={review.id}
              className="inline-flex items-center gap-1 text-xs text-neutral-400 hover:text-danger-700"
            />
          </div>
        ) : null}

        {hasReply && !editing ? (
          <div className="mt-3 ml-8 border-l-4 border-brand-red-200 bg-neutral-50 p-3 pl-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-700">
              <span aria-hidden>↳</span>
              <span>Ответ продавца:</span>
              {review.repliedAt ? (
                <span className="font-regular text-neutral-400">
                  · {dateFormatter.format(new Date(review.repliedAt))}
                </span>
              ) : null}
            </div>
            <div className="mt-1 whitespace-pre-line text-sm text-neutral-700">{review.reply}</div>
            {viewerCanReply ? (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="mt-2 text-xs font-medium text-brand-red-600 hover:text-brand-red-700"
              >
                Изменить ответ
              </button>
            ) : null}
          </div>
        ) : null}

        {viewerCanReply && !hasReply && !editing ? (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="mt-3 rounded-md border border-neutral-200 px-3 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
          >
            Ответить
          </button>
        ) : null}

        {editing ? (
          <ReplyForm
            reviewId={review.id}
            initialText={review.reply}
            onCancel={() => setEditing(false)}
            onSaved={(updated) => {
              setReview(updated);
              setEditing(false);
            }}
          />
        ) : null}
      </div>
    </article>
  );
}
