'use client';

import Image from 'next/image';
import { useState } from 'react';

interface ListingItem {
  id: string;
  shortId: string;
  title: string;
  price: string;
  year: number | null;
  mileage: number | null;
  fraudScore: number;
  createdAt: string;
  author: {
    id: string;
    email: string;
    role: string;
    verifiedPhones: Array<{ phone: string; verifiedAt: string | null }>;
  };
  thumbnail: string | null;
}

interface Props {
  listing: ListingItem;
  onAction: () => void;
}

export function ModerationCard({ listing, onAction }: Props) {
  const [loading, setLoading] = useState(false);
  const [reason, setReason] = useState('');
  const [showRejectForm, setShowRejectForm] = useState(false);

  const handleApprove = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/moderation/${listing.id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Проверено модератором' }),
      });
      if (!res.ok) throw new Error('Ошибка одобрения');
      onAction();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Ошибка');
    } finally {
      setLoading(false);
    }
  };

  const handleReject = async () => {
    if (!reason.trim()) {
      alert('Укажите причину отклонения');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/moderation/${listing.id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      });
      if (!res.ok) throw new Error('Ошибка отклонения');
      onAction();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Ошибка');
    } finally {
      setLoading(false);
    }
  };

  const fraudLevel = listing.fraudScore >= 70 ? 'high' : listing.fraudScore >= 40 ? 'medium' : 'low';
  const fraudColor = fraudLevel === 'high' ? 'text-red-700 bg-red-50' : fraudLevel === 'medium' ? 'text-orange-700 bg-orange-50' : 'text-green-700 bg-green-50';

  const primaryPhone = listing.author.verifiedPhones[0]?.phone || 'Нет телефона';
  const priceNum = parseFloat(listing.price);

  return (
    <div className="rounded-lg border bg-white p-6 shadow-sm">
      <div className="flex gap-6">
        {listing.thumbnail && (
          <div className="relative h-48 w-64 flex-shrink-0 overflow-hidden rounded">
            <Image
              src={listing.thumbnail}
              alt={listing.title}
              fill
              className="object-cover"
            />
          </div>
        )}
        <div className="flex-1">
          <div className="mb-2 flex items-start justify-between">
            <div>
              <h3 className="text-lg font-semibold">{listing.title}</h3>
              <p className="text-sm text-neutral-600">ID: {listing.shortId}</p>
            </div>
            <div className={`rounded px-2 py-1 text-xs font-medium ${fraudColor}`}>
              Риск: {listing.fraudScore}
            </div>
          </div>
          <div className="mb-4 grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-neutral-600">Цена:</span>{' '}
              <span className="font-medium">{priceNum.toLocaleString('ru')} ₽</span>
            </div>
            {listing.year && (
              <div>
                <span className="text-neutral-600">Год:</span>{' '}
                <span className="font-medium">{listing.year}</span>
              </div>
            )}
            {listing.mileage && (
              <div>
                <span className="text-neutral-600">Пробег:</span>{' '}
                <span className="font-medium">{listing.mileage.toLocaleString('ru')} км</span>
              </div>
            )}
            <div>
              <span className="text-neutral-600">Создано:</span>{' '}
              <span className="font-medium">{new Date(listing.createdAt).toLocaleDateString('ru')}</span>
            </div>
          </div>
          <div className="mb-4 rounded bg-neutral-50 p-3 text-sm">
            <div className="mb-1 font-medium">Автор:</div>
            <div className="text-neutral-600">{listing.author.email}</div>
            <div className="text-neutral-600">{primaryPhone}</div>
            <div className="text-xs text-neutral-500">Роль: {listing.author.role}</div>
          </div>
          {!showRejectForm ? (
            <div className="flex gap-3">
              <button
                onClick={handleApprove}
                disabled={loading}
                className="rounded bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
              >
                Одобрить
              </button>
              <button
                onClick={() => setShowRejectForm(true)}
                disabled={loading}
                className="rounded bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                Отклонить
              </button>
              <a
                href={`/listing/${listing.shortId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded border px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
              >
                Открыть
              </a>
            </div>
          ) : (
            <div className="space-y-3">
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Причина отклонения..."
                className="w-full rounded border p-3 text-sm"
                rows={3}
              />
              <div className="flex gap-3">
                <button
                  onClick={handleReject}
                  disabled={loading}
                  className="rounded bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                >
                  Отклонить
                </button>
                <button
                  onClick={() => setShowRejectForm(false)}
                  disabled={loading}
                  className="rounded border px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
                >
                  Отмена
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
