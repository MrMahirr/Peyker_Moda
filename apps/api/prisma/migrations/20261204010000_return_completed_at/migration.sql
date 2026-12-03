-- AlterTable
ALTER TABLE "returns" ADD COLUMN     "completedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "returns_completedAt_idx" ON "returns"("completedAt");


-- Backfill: completed returns get their last update time as completion time (legacy approximation).
UPDATE "returns" SET "completedAt" = "updatedAt" WHERE "status" = 'COMPLETED' AND "completedAt" IS NULL;
