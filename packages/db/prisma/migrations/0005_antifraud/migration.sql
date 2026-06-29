-- 0005_antifraud
-- Трек K: модели Anti-fraud. Добавляются в конец схемы, существующие
-- сущности не трогаются. FK-связи с User/Listing на уровне приложения,
-- не SQL — чтобы не модифицировать существующие модели.

-- CreateEnum
CREATE TYPE "BlacklistType" AS ENUM ('PHONE', 'EMAIL', 'IP');

-- CreateEnum
CREATE TYPE "FraudReportType" AS ENUM (
  'PHOTO_DUPLICATE',
  'TEXT_DUPLICATE',
  'MULTI_ACCOUNT',
  'BLACKLIST_HIT',
  'HIGH_SCORE'
);

-- CreateEnum
CREATE TYPE "FraudReportSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "FraudReportStatus" AS ENUM ('OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED');

-- CreateTable: BlacklistEntry
CREATE TABLE "BlacklistEntry" (
    "id" TEXT NOT NULL,
    "type" "BlacklistType" NOT NULL,
    "value" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "addedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BlacklistEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BlacklistEntry_type_value_key" ON "BlacklistEntry" ("type", "value");
CREATE INDEX "BlacklistEntry_type_expiresAt_idx" ON "BlacklistEntry" ("type", "expiresAt");
CREATE INDEX "BlacklistEntry_addedById_createdAt_idx" ON "BlacklistEntry" ("addedById", "createdAt");

-- CreateTable: DeviceFingerprint
CREATE TABLE "DeviceFingerprint" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ipFirst" TEXT NOT NULL,
    "ipLast" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeviceFingerprint_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DeviceFingerprint_userId_hash_key" ON "DeviceFingerprint" ("userId", "hash");
CREATE INDEX "DeviceFingerprint_hash_idx" ON "DeviceFingerprint" ("hash");
CREATE INDEX "DeviceFingerprint_userId_lastSeenAt_idx" ON "DeviceFingerprint" ("userId", "lastSeenAt");

-- CreateTable: FraudReport
CREATE TABLE "FraudReport" (
    "id" TEXT NOT NULL,
    "type" "FraudReportType" NOT NULL,
    "severity" "FraudReportSeverity" NOT NULL DEFAULT 'MEDIUM',
    "payload" JSONB NOT NULL,
    "listingId" TEXT,
    "userId" TEXT,
    "status" "FraudReportStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FraudReport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "FraudReport_status_createdAt_idx" ON "FraudReport" ("status", "createdAt");
CREATE INDEX "FraudReport_type_status_idx" ON "FraudReport" ("type", "status");
CREATE INDEX "FraudReport_listingId_idx" ON "FraudReport" ("listingId");
CREATE INDEX "FraudReport_userId_idx" ON "FraudReport" ("userId");

-- CreateTable: ListingScore
CREATE TABLE "ListingScore" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "signals" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ListingScore_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ListingScore_listingId_key" ON "ListingScore" ("listingId");
CREATE INDEX "ListingScore_score_idx" ON "ListingScore" ("score");
