-- 060_affiliate_commission_window.sql
--
-- Adds a per-affiliate `commission_window_months` column so admins can grant
-- "lifetime" (permanent) commissions for special partners while keeping the
-- default 12-month window for everyone else.
--
-- Semantics:
--   NULL  → permanent / lifetime commissions (no cap)
--   N > 0 → commission caps after N billing cycles per referred customer
--           (the existing affiliate_referrals.billing_month counter is the
--           source of truth)
--
-- Default of 12 mirrors the previous hard-coded COMMISSION_MONTHS_CAP constant
-- so existing affiliates keep their current behaviour after migration.

ALTER TABLE public.affiliates
  ADD COLUMN IF NOT EXISTS commission_window_months INT NULL;

COMMENT ON COLUMN public.affiliates.commission_window_months IS
  'NULL = lifetime / permanent commissions. Otherwise commission stops after N billing cycles per referred customer.';

-- Backfill existing rows to the previous 12-month behaviour. New rows insert
-- without a value and the application layer is responsible for setting it.
UPDATE public.affiliates
SET commission_window_months = 12
WHERE commission_window_months IS NULL;
