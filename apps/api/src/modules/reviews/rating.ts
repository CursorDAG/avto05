import type { Prisma } from '@avto05/db';

import { PrismaService } from '../prisma/prisma.service.js';

// Чистая логика расчёта рейтинга — отделена для unit-тестов.
export interface RatingAggregate {
  average: number;
  count: number;
}

export function computeAverage(rows: Array<{ rating: number }>): RatingAggregate {
  const count = rows.length;
  if (count === 0) return { average: 0, count: 0 };
  const sum = rows.reduce((acc, r) => acc + r.rating, 0);
  // Округление до 2 знаков, как в большинстве UX-конвенций для звёзд.
  return { average: Math.round((sum / count) * 100) / 100, count };
}

export async function recalcUserRating(
  prisma: PrismaService | Prisma.TransactionClient,
  userId: string,
): Promise<RatingAggregate> {
  const rows = await prisma.review.findMany({
    where: { targetUserId: userId, status: 'APPROVED' },
    select: { rating: true },
  });
  const agg = computeAverage(rows);
  await prisma.user.update({
    where: { id: userId },
    data: { rating: agg.average, reviewsCount: agg.count },
  });
  return agg;
}
