CREATE TYPE "PromotionCreditSource" AS ENUM ('SIGNUP_BONUS', 'ADMIN_GRANT');

CREATE TABLE "PromotionCredit" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "PromotionType" NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "source" "PromotionCreditSource" NOT NULL DEFAULT 'ADMIN_GRANT',
    "note" TEXT,
    "expiresAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PromotionCredit_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PromotionCredit_userId_type_expiresAt_idx" ON "PromotionCredit"("userId", "type", "expiresAt");
CREATE INDEX "PromotionCredit_createdAt_idx" ON "PromotionCredit"("createdAt");

ALTER TABLE "PromotionCredit" ADD CONSTRAINT "PromotionCredit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PromotionCredit" ADD CONSTRAINT "PromotionCredit_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
