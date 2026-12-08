-- AlterTable
ALTER TABLE "customer_sessions" ADD COLUMN "displacedTokenHash" TEXT,
ADD COLUMN "displacedAt" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "customer_sessions_displacedTokenHash_key" ON "customer_sessions"("displacedTokenHash");
