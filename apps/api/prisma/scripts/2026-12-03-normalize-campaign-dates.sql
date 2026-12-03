-- =============================================================================
-- One-off, idempotent data normalization script:
-- Normalize legacy campaign and coupon startDate / endDate values stored at
-- exact UTC midnight (00:00:00.000) to Europe/Istanbul business-day boundaries:
--   - startDate (00:00:00.000 UTC) -> 00:00:00.000 Europe/Istanbul of that date
--   - endDate   (00:00:00.000 UTC) -> 23:59:59.999 Europe/Istanbul of that date
--     (computed as next calendar day 00:00:00 Europe/Istanbul minus 1 ms)
--
-- Schema note (apps/api/prisma/schema.prisma):
--   - Tables:  "campaigns" (@@map("campaigns")), "coupons" (@@map("coupons"))
--   - Columns: "startDate" TIMESTAMP(3) NOT NULL, "endDate" TIMESTAMP(3) NOT NULL
--   - Prisma stores TIMESTAMP(3) (timestamp without time zone) values in UTC.
--     Therefore "<col>"::date and "<col>"::time operate directly on UTC values
--     and are independent of the database session TimeZone.
--
-- Usage:
--   1. Take a database backup (or snapshot) before running any UPDATE.
--   2. Run ONLY the STEP 1 (PREVIEW) SELECT queries first and verify the rows
--      and proposed new timestamps. Save the returned IDs in case rollback is
--      ever needed.
--   3. Run STEP 2 (UPDATE TRANSACTION) to apply the normalization atomically.
--   4. Re-running STEP 1 or STEP 2 afterwards is safe (idempotent): normalized
--      rows no longer have time-of-day 00:00:00.000 UTC and will not match.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- STEP 1: PREVIEW (run this first; read-only)
-- -----------------------------------------------------------------------------

SELECT
  'campaigns' AS table_name,
  id,
  name AS label,
  "startDate" AS current_start_utc,
  CASE
    WHEN "startDate"::time = TIME '00:00:00' THEN
      (("startDate"::date)::timestamp AT TIME ZONE 'Europe/Istanbul') AT TIME ZONE 'UTC'
    ELSE "startDate"
  END AS new_start_utc,
  "endDate" AS current_end_utc,
  CASE
    WHEN "endDate"::time = TIME '00:00:00' THEN
      ((("endDate"::date + 1)::timestamp AT TIME ZONE 'Europe/Istanbul') - INTERVAL '1 millisecond') AT TIME ZONE 'UTC'
    ELSE "endDate"
  END AS new_end_utc
FROM "campaigns"
WHERE "startDate"::time = TIME '00:00:00'
   OR "endDate"::time = TIME '00:00:00'
ORDER BY "createdAt" ASC;

SELECT
  'coupons' AS table_name,
  id,
  code AS label,
  "startDate" AS current_start_utc,
  CASE
    WHEN "startDate"::time = TIME '00:00:00' THEN
      (("startDate"::date)::timestamp AT TIME ZONE 'Europe/Istanbul') AT TIME ZONE 'UTC'
    ELSE "startDate"
  END AS new_start_utc,
  "endDate" AS current_end_utc,
  CASE
    WHEN "endDate"::time = TIME '00:00:00' THEN
      ((("endDate"::date + 1)::timestamp AT TIME ZONE 'Europe/Istanbul') - INTERVAL '1 millisecond') AT TIME ZONE 'UTC'
    ELSE "endDate"
  END AS new_end_utc
FROM "coupons"
WHERE "startDate"::time = TIME '00:00:00'
   OR "endDate"::time = TIME '00:00:00'
ORDER BY "createdAt" ASC;

-- -----------------------------------------------------------------------------
-- STEP 2: UPDATE TRANSACTION (run after verifying STEP 1 output)
-- -----------------------------------------------------------------------------

BEGIN;

UPDATE "campaigns"
SET
  "startDate" = CASE
    WHEN "startDate"::time = TIME '00:00:00' THEN
      (("startDate"::date)::timestamp AT TIME ZONE 'Europe/Istanbul') AT TIME ZONE 'UTC'
    ELSE "startDate"
  END,
  "endDate" = CASE
    WHEN "endDate"::time = TIME '00:00:00' THEN
      ((("endDate"::date + 1)::timestamp AT TIME ZONE 'Europe/Istanbul') - INTERVAL '1 millisecond') AT TIME ZONE 'UTC'
    ELSE "endDate"
  END
WHERE "startDate"::time = TIME '00:00:00'
   OR "endDate"::time = TIME '00:00:00';

UPDATE "coupons"
SET
  "startDate" = CASE
    WHEN "startDate"::time = TIME '00:00:00' THEN
      (("startDate"::date)::timestamp AT TIME ZONE 'Europe/Istanbul') AT TIME ZONE 'UTC'
    ELSE "startDate"
  END,
  "endDate" = CASE
    WHEN "endDate"::time = TIME '00:00:00' THEN
      ((("endDate"::date + 1)::timestamp AT TIME ZONE 'Europe/Istanbul') - INTERVAL '1 millisecond') AT TIME ZONE 'UTC'
    ELSE "endDate"
  END
WHERE "startDate"::time = TIME '00:00:00'
   OR "endDate"::time = TIME '00:00:00';

COMMIT;

-- -----------------------------------------------------------------------------
-- ROLLBACK NOTE
-- -----------------------------------------------------------------------------
-- To revert converted rows back to 00:00:00.000 UTC of their Europe/Istanbul
-- calendar date, restrict the UPDATE to the IDs captured from STEP 1 so newly
-- created rows (which legitimately use business-day boundaries) are untouched:
--
-- BEGIN;
--
-- UPDATE "campaigns"
-- SET
--   "startDate" = CASE
--     WHEN (("startDate" AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Istanbul')::time = TIME '00:00:00' THEN
--       ((("startDate" AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Istanbul')::date)::timestamp
--     ELSE "startDate"
--   END,
--   "endDate" = CASE
--     WHEN (("endDate" AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Istanbul')::time = TIME '23:59:59.999' THEN
--       ((("endDate" AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Istanbul')::date)::timestamp
--     ELSE "endDate"
--   END
-- WHERE id IN (/* paste campaign IDs from STEP 1 preview */);
--
-- UPDATE "coupons"
-- SET
--   "startDate" = CASE
--     WHEN (("startDate" AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Istanbul')::time = TIME '00:00:00' THEN
--       ((("startDate" AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Istanbul')::date)::timestamp
--     ELSE "startDate"
--   END,
--   "endDate" = CASE
--     WHEN (("endDate" AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Istanbul')::time = TIME '23:59:59.999' THEN
--       ((("endDate" AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Istanbul')::date)::timestamp
--     ELSE "endDate"
--   END
-- WHERE id IN (/* paste coupon IDs from STEP 1 preview */);
--
-- COMMIT;
