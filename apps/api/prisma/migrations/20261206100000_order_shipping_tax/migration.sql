-- AlterTable
ALTER TABLE "orders" ADD COLUMN "shippingTaxAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN "shippingTaxRate" DECIMAL(5,2);
