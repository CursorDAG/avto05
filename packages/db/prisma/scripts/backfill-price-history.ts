// Одноразовый backfill: переносит исторические записи ListingHistory
// (action='PRICE_CHANGED') в новую таблицу PriceHistory.
//
// Идемпотентен: пропускает строки, для которых уже существует PriceHistory
// с тем же listingId и changedAt (createdAt из ListingHistory).
//
// Запуск:
//   pnpm --filter @avto05/db exec tsx prisma/scripts/backfill-price-history.ts
//
// После успешного прогона дополнить docs/CHANGELOG-track-N.md числами:
// scanned / inserted / skipped.

import { PrismaClient, type Currency } from '@prisma/client';

interface PriceChangeState {
  price?: string;
  currency?: string;
}

interface BackfillResult {
  scanned: number;
  inserted: number;
  skippedExisting: number;
  skippedInvalid: number;
}

async function backfill(prisma: PrismaClient): Promise<BackfillResult> {
  const result: BackfillResult = {
    scanned: 0,
    inserted: 0,
    skippedExisting: 0,
    skippedInvalid: 0,
  };

  const rows = await prisma.listingHistory.findMany({
    where: { action: 'PRICE_CHANGED' },
    orderBy: { createdAt: 'asc' },
    select: {
      listingId: true,
      fromState: true,
      toState: true,
      createdAt: true,
    },
  });

  result.scanned = rows.length;

  for (const row of rows) {
    const from = (row.fromState ?? {}) as PriceChangeState;
    const to = (row.toState ?? {}) as PriceChangeState;

    const oldPriceStr = from.price;
    const newPriceStr = to.price;
    const currency = (to.currency ?? from.currency) as Currency | undefined;

    if (!oldPriceStr || !newPriceStr || !currency) {
      result.skippedInvalid += 1;
      continue;
    }

    const existing = await prisma.priceHistory.findFirst({
      where: { listingId: row.listingId, changedAt: row.createdAt },
      select: { id: true },
    });
    if (existing) {
      result.skippedExisting += 1;
      continue;
    }

    await prisma.priceHistory.create({
      data: {
        listingId: row.listingId,
        oldPrice: oldPriceStr,
        newPrice: newPriceStr,
        currency,
        changedAt: row.createdAt,
      },
    });
    result.inserted += 1;
  }

  return result;
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    const result = await backfill(prisma);
    // eslint-disable-next-line no-console
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
