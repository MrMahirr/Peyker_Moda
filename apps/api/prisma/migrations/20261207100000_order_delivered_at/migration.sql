-- AlterTable
ALTER TABLE "orders" ADD COLUMN "deliveredAt" TIMESTAMP(3);

-- Backfill: teslim edilmiş / tamamlanmış / iade edilmiş siparişlerde gönderilerdeki en büyük deliveredAt, yoksa updatedAt
UPDATE "orders" AS o
SET "deliveredAt" = COALESCE(
  (
    SELECT MAX(s."deliveredAt")
    FROM "shipments" AS s
    WHERE s."orderId" = o."id"
      AND s."deliveredAt" IS NOT NULL
  ),
  o."updatedAt"
)
WHERE o."status" IN ('DELIVERED', 'COMPLETED', 'RETURNED')
  AND o."deliveredAt" IS NULL;
