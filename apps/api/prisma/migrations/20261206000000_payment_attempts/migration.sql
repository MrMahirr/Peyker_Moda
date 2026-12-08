-- CreateEnum
CREATE TYPE "PaymentAttemptStatus" AS ENUM ('INITIALIZED', 'SUCCEEDED', 'FAILED', 'EXPIRED', 'REFUND_REQUIRED', 'REFUND_IN_PROGRESS', 'CANCELLED', 'REFUNDED');

-- AlterTable
ALTER TABLE "payments" ADD COLUMN "paidPrice" DECIMAL(12,2),
ADD COLUMN "provider" TEXT,
ADD COLUMN "providerPaymentId" TEXT,
ADD COLUMN "installment" INTEGER,
ADD COLUMN "attemptId" TEXT;

-- CreateTable
CREATE TABLE "payment_attempts" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "token" TEXT,
    "conversationId" TEXT NOT NULL,
    "status" "PaymentAttemptStatus" NOT NULL DEFAULT 'INITIALIZED',
    "price" DECIMAL(12,2) NOT NULL,
    "paidPrice" DECIMAL(12,2),
    "currency" TEXT NOT NULL DEFAULT 'TRY',
    "installment" INTEGER,
    "providerPaymentId" TEXT,
    "fraudStatus" INTEGER,
    "itemTransactions" JSONB,
    "refundedTransactionIds" JSONB,
    "refundLockedAt" TIMESTAMP(3),
    "errorMessage" TEXT,
    "rawResponse" JSONB,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "payment_attempts_token_key" ON "payment_attempts"("token");

-- CreateIndex
CREATE INDEX "payment_attempts_orderId_idx" ON "payment_attempts"("orderId");

-- CreateIndex
CREATE INDEX "payment_attempts_status_expiresAt_idx" ON "payment_attempts"("status", "expiresAt");

-- AddForeignKey
ALTER TABLE "payment_attempts" ADD CONSTRAINT "payment_attempts_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
