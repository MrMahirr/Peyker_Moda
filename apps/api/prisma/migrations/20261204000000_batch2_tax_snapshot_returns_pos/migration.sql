-- CreateEnum
CREATE TYPE "PaymentKind" AS ENUM ('CHARGE', 'REFUND');

-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'STORE_CREDIT';

-- AlterTable
ALTER TABLE "order_items" ADD COLUMN "taxRate" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "taxAmount" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN "taxRate" INTEGER,
ADD COLUMN "taxAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN "posSessionId" TEXT,
ADD COLUMN "reservationExpiresAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "payments" ADD COLUMN "kind" "PaymentKind" NOT NULL DEFAULT 'CHARGE',
ADD COLUMN "posSessionId" TEXT;

-- AlterTable
ALTER TABLE "return_items" ADD COLUMN "taxRate" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "refundAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN "refundTaxAmount" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "returns" ADD COLUMN "createdById" TEXT,
ADD COLUMN "approvedById" TEXT,
ADD COLUMN "approvedAt" TIMESTAMP(3),
ADD COLUMN "refundMethod" "PaymentMethod",
ADD COLUMN "cashRefundApprovedById" TEXT,
ADD COLUMN "creditedOrderId" TEXT;

-- AlterTable
ALTER TABLE "transactions" ADD COLUMN "taxRate" INTEGER,
ADD COLUMN "taxAmount" DECIMAL(12,2);

-- Backfill tax snapshots for legacy rows.
-- VAT is INCLUDED in gross prices: vat = ROUND(gross - gross / (1 + r / 100), 2).
-- Effective rate r resolves from settings ('taxRate', then legacy 'receiptTaxRate'),
-- guarded with regex '^\d+$' and bounded to 0..100 so non-numeric/invalid values fall back to 20.
-- Legacy transactions intentionally keep taxRate and taxAmount as NULL.

-- Backfill order_items: VAT extracted from line item gross total.
WITH tax_cfg AS (
    SELECT COALESCE(
        (
            SELECT CASE
                WHEN trim("value") ~ '^\d+$' THEN
                    CASE
                        WHEN trim("value")::numeric BETWEEN 0 AND 100 THEN trim("value")::integer
                        ELSE NULL
                    END
                ELSE NULL
            END
            FROM "settings"
            WHERE "key" = 'taxRate'
            LIMIT 1
        ),
        (
            SELECT CASE
                WHEN trim("value") ~ '^\d+$' THEN
                    CASE
                        WHEN trim("value")::numeric BETWEEN 0 AND 100 THEN trim("value")::integer
                        ELSE NULL
                    END
                ELSE NULL
            END
            FROM "settings"
            WHERE "key" = 'receiptTaxRate'
            LIMIT 1
        ),
        20
    ) AS "r"
)
UPDATE "order_items"
SET
    "taxRate" = tax_cfg."r",
    "taxAmount" = ROUND("total" - ("total" / (1 + (tax_cfg."r"::numeric / 100))), 2)
FROM tax_cfg;

-- Backfill orders: VAT on goods only (totalAmount - shippingCost; shipping excluded).
WITH tax_cfg AS (
    SELECT COALESCE(
        (
            SELECT CASE
                WHEN trim("value") ~ '^\d+$' THEN
                    CASE
                        WHEN trim("value")::numeric BETWEEN 0 AND 100 THEN trim("value")::integer
                        ELSE NULL
                    END
                ELSE NULL
            END
            FROM "settings"
            WHERE "key" = 'taxRate'
            LIMIT 1
        ),
        (
            SELECT CASE
                WHEN trim("value") ~ '^\d+$' THEN
                    CASE
                        WHEN trim("value")::numeric BETWEEN 0 AND 100 THEN trim("value")::integer
                        ELSE NULL
                    END
                ELSE NULL
            END
            FROM "settings"
            WHERE "key" = 'receiptTaxRate'
            LIMIT 1
        ),
        20
    ) AS "r"
)
UPDATE "orders"
SET
    "taxRate" = tax_cfg."r",
    "taxAmount" = ROUND(
        GREATEST("totalAmount" - "shippingCost", 0)
        - (GREATEST("totalAmount" - "shippingCost", 0) / (1 + (tax_cfg."r"::numeric / 100))),
        2
    )
FROM tax_cfg;

-- Backfill return_items: set taxRate to effective rate; legacy refundAmount and refundTaxAmount remain 0 (unknown).
WITH tax_cfg AS (
    SELECT COALESCE(
        (
            SELECT CASE
                WHEN trim("value") ~ '^\d+$' THEN
                    CASE
                        WHEN trim("value")::numeric BETWEEN 0 AND 100 THEN trim("value")::integer
                        ELSE NULL
                    END
                ELSE NULL
            END
            FROM "settings"
            WHERE "key" = 'taxRate'
            LIMIT 1
        ),
        (
            SELECT CASE
                WHEN trim("value") ~ '^\d+$' THEN
                    CASE
                        WHEN trim("value")::numeric BETWEEN 0 AND 100 THEN trim("value")::integer
                        ELSE NULL
                    END
                ELSE NULL
            END
            FROM "settings"
            WHERE "key" = 'receiptTaxRate'
            LIMIT 1
        ),
        20
    ) AS "r"
)
UPDATE "return_items"
SET
    "taxRate" = tax_cfg."r",
    "refundAmount" = 0,
    "refundTaxAmount" = 0
FROM tax_cfg;

-- Deduplicate existing payments sharing the same non-null (orderId, reference)
-- before creating the unique index: keep the oldest row (createdAt ASC, id ASC) and delete later duplicates.
DELETE FROM "payments"
WHERE "id" IN (
    SELECT "id"
    FROM (
        SELECT
            "id",
            ROW_NUMBER() OVER (
                PARTITION BY "orderId", "reference"
                ORDER BY "createdAt" ASC, "id" ASC
            ) AS "rn"
        FROM "payments"
        WHERE "reference" IS NOT NULL
    ) AS "duplicates"
    WHERE "duplicates"."rn" > 1
);

-- CreateIndex
CREATE INDEX "orders_posSessionId_idx" ON "orders"("posSessionId");

-- CreateIndex
CREATE INDEX "orders_status_reservationExpiresAt_idx" ON "orders"("status", "reservationExpiresAt");

-- CreateIndex
CREATE INDEX "orders_couponCode_customerId_idx" ON "orders"("couponCode", "customerId");

-- CreateIndex
CREATE UNIQUE INDEX "payments_orderId_reference_key" ON "payments"("orderId", "reference");

-- CreateIndex
CREATE INDEX "returns_status_idx" ON "returns"("status");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_posSessionId_fkey" FOREIGN KEY ("posSessionId") REFERENCES "pos_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_posSessionId_fkey" FOREIGN KEY ("posSessionId") REFERENCES "pos_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "returns" ADD CONSTRAINT "returns_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "returns" ADD CONSTRAINT "returns_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "returns" ADD CONSTRAINT "returns_cashRefundApprovedById_fkey" FOREIGN KEY ("cashRefundApprovedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "returns" ADD CONSTRAINT "returns_creditedOrderId_fkey" FOREIGN KEY ("creditedOrderId") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
