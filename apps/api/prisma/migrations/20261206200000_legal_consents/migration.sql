-- AlterTable
ALTER TABLE "customers" ADD COLUMN "kvkkAcknowledgedAt" TIMESTAMP(3),
ADD COLUMN "marketingConsent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "marketingConsentAt" TIMESTAMP(3),
ADD COLUMN "marketingConsentChannel" TEXT;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN "legalConsentVersion" TEXT,
ADD COLUMN "legalConsentAcceptedAt" TIMESTAMP(3),
ADD COLUMN "legalConsentIp" TEXT,
ADD COLUMN "contractSnapshot" JSONB;
