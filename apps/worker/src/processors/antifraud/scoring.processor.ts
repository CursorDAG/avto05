// [track-K] Scoring (K5).
// На сабмит листинга собирает сигналы, считает score 0..100 (см. scoring.ts),
// upsert'ит ListingScore, обновляет Listing.fraudScore и при score > threshold:
// 1) создаёт FraudReport(HIGH_SCORE);
// 2) переводит листинг SUBMITTED → NEEDS_HUMAN (или AUTO_APPROVED → NEEDS_HUMAN).
// Чистая функция scoreListing — в shared scoring.ts (юнит-тестируется отдельно).

import type { Prisma, PrismaClient } from '@avto05/db';
import { ANTIFRAUD_QUEUES, type AntifraudScoringJob } from '@avto05/validators';
import { Worker } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

import type { AntifraudConfig } from './config.js';
import { scoreListing, type ScoringSignals } from './scoring.js';

export interface ScoringDeps {
  redis: Redis;
  prisma: PrismaClient;
  logger: Logger;
  config: AntifraudConfig;
  // [worker-audit] dedicated connection per Worker
  createWorkerConnection?: () => Redis;
}

export function createAntifraudScoringWorker(deps: ScoringDeps): Worker<AntifraudScoringJob> {
  const log = deps.logger.child({ queue: ANTIFRAUD_QUEUES.scoring });
  const worker = new Worker<AntifraudScoringJob>(
    ANTIFRAUD_QUEUES.scoring,
    async (job) => processScoringJob(job.data, deps, log),
    { connection: deps.createWorkerConnection?.() ?? deps.redis, concurrency: 2 },
  );
  worker.on('failed', (job, err) =>
    log.error({ jobId: job?.id, err: err.message }, 'antifraud-scoring failed'),
  );
  worker.on('completed', (job) =>
    log.debug({ jobId: job.id, listingId: job.data.listingId }, 'antifraud-scoring done'),
  );
  return worker;
}

export async function processScoringJob(
  data: AntifraudScoringJob,
  deps: Pick<ScoringDeps, 'prisma' | 'config'>,
  log: Logger,
): Promise<void> {
  const signals = await collectSignals(data, deps.prisma, deps.config);
  const result = scoreListing(signals);

  // Upsert ListingScore (unique listingId).
  await deps.prisma.listingScore.upsert({
    where: { listingId: data.listingId },
    create: {
      listingId: data.listingId,
      score: result.score,
      signals: result.signals as unknown as Prisma.InputJsonValue,
    },
    update: {
      score: result.score,
      signals: result.signals as unknown as Prisma.InputJsonValue,
    },
  });

  await deps.prisma.listing.update({
    where: { id: data.listingId },
    data: { fraudScore: result.score },
  });

  if (result.score > deps.config.scoreThreshold) {
    const dedupeKey = `score:${data.listingId}`;
    const existing = await deps.prisma.fraudReport.findFirst({
      where: {
        type: 'HIGH_SCORE',
        status: { in: ['OPEN', 'IN_REVIEW'] },
        payload: { path: ['dedupeKey'], equals: dedupeKey },
      },
      select: { id: true },
    });
    if (!existing) {
      await deps.prisma.fraudReport.create({
        data: {
          type: 'HIGH_SCORE',
          severity: result.score >= 80 ? 'HIGH' : 'MEDIUM',
          payload: {
            dedupeKey,
            score: result.score,
            threshold: deps.config.scoreThreshold,
            signals: result.signals,
          } as Prisma.InputJsonValue,
          listingId: data.listingId,
          userId: data.authorId,
        },
      });
    }

    // Переход в NEEDS_HUMAN допустим только из SUBMITTED / AUTO_APPROVED
    // (см. listings/state-machine.ts). Если уже PUBLISHED / NEEDS_HUMAN —
    // не трогаем.
    const current = await deps.prisma.listing.findUnique({
      where: { id: data.listingId },
      select: { status: true },
    });
    if (current && (current.status === 'SUBMITTED' || current.status === 'AUTO_APPROVED')) {
      await deps.prisma.listing.update({
        where: { id: data.listingId },
        data: { status: 'NEEDS_HUMAN' },
      });
      await deps.prisma.listingHistory.create({
        data: {
          listingId: data.listingId,
          action: 'STATUS_CHANGE',
          fromState: { status: current.status },
          toState: { status: 'NEEDS_HUMAN', reason: 'antifraud:high-score' },
          reason: `fraud score ${result.score} > ${deps.config.scoreThreshold}`,
        },
      });
    }

    log.info(
      { listingId: data.listingId, score: result.score, signals: result.signals.length },
      'high-score listing escalated to NEEDS_HUMAN',
    );
  } else {
    log.debug(
      { listingId: data.listingId, score: result.score },
      'scoring done (under threshold)',
    );
  }
}

async function collectSignals(
  data: AntifraudScoringJob,
  prisma: PrismaClient,
  config: AntifraudConfig,
): Promise<ScoringSignals> {
  const [author, listing, verifiedPhones] = await Promise.all([
    prisma.user.findUnique({
      where: { id: data.authorId },
      select: { id: true, email: true, createdAt: true },
    }),
    prisma.listing.findUnique({
      where: { id: data.listingId },
      select: {
        id: true,
        description: true,
        contentHash: true,
        photos: { select: { id: true, pHash: true } },
      },
    }),
    prisma.verifiedPhone.findMany({
      where: { userId: data.authorId },
      select: { phone: true },
    }),
  ]);

  const newUserUnder24h = author
    ? Date.now() - author.createdAt.getTime() < config.newUserHours * 3600 * 1000
    : false;

  const photoIds = listing?.photos.map((p) => p.id) ?? [];
  let photoMatchCount = 0;
  if (photoIds.length > 0) {
    photoMatchCount = await prisma.fraudReport.count({
      where: {
        type: 'PHOTO_DUPLICATE',
        status: { in: ['OPEN', 'IN_REVIEW'] },
        listingId: data.listingId,
      },
    });
  }
  const hasDuplicatePhoto = photoMatchCount > 0;

  const textReport = await prisma.fraudReport.findFirst({
    where: {
      type: 'TEXT_DUPLICATE',
      listingId: data.listingId,
      status: { in: ['OPEN', 'IN_REVIEW'] },
    },
    select: { payload: true },
  });
  const textMatches =
    (textReport?.payload as { matches?: Array<{ distance: number }> } | null)?.matches ?? [];
  const hasDuplicateText = textMatches.length > 0;
  const duplicateTextHamming = hasDuplicateText
    ? Math.min(...textMatches.map((m) => m.distance))
    : null;

  const blacklistChecks: Array<{ kind: 'PHONE' | 'EMAIL' | 'IP'; value: string }> = [];
  if (data.ip) blacklistChecks.push({ kind: 'IP', value: data.ip });
  if (author?.email) blacklistChecks.push({ kind: 'EMAIL', value: author.email.toLowerCase() });
  for (const p of verifiedPhones) {
    blacklistChecks.push({ kind: 'PHONE', value: p.phone });
  }

  const now = new Date();
  const blacklistHits = await prisma.blacklistEntry.findMany({
    where: {
      OR: blacklistChecks.map((c) => ({ type: c.kind, value: c.value })),
      AND: [{ OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }],
    },
    select: { type: true },
  });
  const ipBlacklistHit = blacklistHits.some((h) => h.type === 'IP');
  const emailBlacklistHit = blacklistHits.some((h) => h.type === 'EMAIL');
  const phoneBlacklistHit = blacklistHits.some((h) => h.type === 'PHONE');

  let multiAccountFingerprint = false;
  let multiAccountUsersCount = 0;
  // Берём все FP-хэши, связанные с автором, и ищем других юзеров с теми же
  // FP. data.fingerprint (из payload job'а) используется как hint, если есть,
  // иначе полностью полагаемся на DB.
  const authorFingerprints = await prisma.deviceFingerprint.findMany({
    where: { userId: data.authorId },
    select: { hash: true },
  });
  const fpHashes = new Set<string>(authorFingerprints.map((f) => f.hash));
  if (data.fingerprint) fpHashes.add(data.fingerprint);
  if (fpHashes.size > 0) {
    const others = await prisma.deviceFingerprint.findMany({
      where: {
        hash: { in: [...fpHashes] },
        userId: { not: data.authorId },
      },
      select: { userId: true, hash: true },
      distinct: ['userId'],
      take: 50,
    });
    multiAccountUsersCount = others.length;
    multiAccountFingerprint = others.length > 0;

    if (multiAccountFingerprint) {
      const sharedHash = others[0]?.hash ?? '';
      const dedupeKey = `multiacc:${data.authorId}:${sharedHash.slice(0, 16)}`;
      const existing = await prisma.fraudReport.findFirst({
        where: {
          type: 'MULTI_ACCOUNT',
          status: { in: ['OPEN', 'IN_REVIEW'] },
          payload: { path: ['dedupeKey'], equals: dedupeKey },
        },
        select: { id: true },
      });
      if (!existing) {
        await prisma.fraudReport.create({
          data: {
            type: 'MULTI_ACCOUNT',
            severity: 'HIGH',
            payload: {
              dedupeKey,
              fingerprintHash: sharedHash,
              otherUserIds: others.map((o) => o.userId),
            } as Prisma.InputJsonValue,
            userId: data.authorId,
            listingId: data.listingId,
          },
        });
      }
    }
  }

  if (ipBlacklistHit || emailBlacklistHit || phoneBlacklistHit) {
    const dedupeKey = `bl:${data.listingId}`;
    const existing = await prisma.fraudReport.findFirst({
      where: {
        type: 'BLACKLIST_HIT',
        status: { in: ['OPEN', 'IN_REVIEW'] },
        payload: { path: ['dedupeKey'], equals: dedupeKey },
      },
      select: { id: true },
    });
    if (!existing) {
      await prisma.fraudReport.create({
        data: {
          type: 'BLACKLIST_HIT',
          severity: 'HIGH',
          payload: {
            dedupeKey,
            kinds: blacklistHits.map((h) => h.type),
          } as Prisma.InputJsonValue,
          userId: data.authorId,
          listingId: data.listingId,
        },
      });
    }
  }

  const contactSharedMessages = await prisma.message.count({
    where: {
      authorId: data.authorId,
      systemType: 'CONTACT_SHARED',
    },
  });

  return {
    newUserUnder24h,
    hasDuplicatePhoto,
    duplicatePhotoMatchCount: photoMatchCount,
    hasDuplicateText,
    duplicateTextHamming,
    ipBlacklistHit,
    phoneBlacklistHit,
    emailBlacklistHit,
    multiAccountFingerprint,
    multiAccountUsersCount,
    contactSharedMessages,
  };
}
