-- 050: Promo codes — Stripe sync
--
-- Background:
--   Migration 020 created promo_codes / promo_code_redemptions as a
--   stand-alone in-house discount system. It was never wired to any
--   checkout flow, so codes created via /admin/promo-codes never worked
--   when users typed them on Stripe Checkout. Combined with the BYOK
--   pivot deleting the AI-credit system, the `credits` discount_type also
--   has no downstream consumer.
--
-- This migration repurposes promo_codes as a Stripe-mirrored table:
--   - Admin creates a code → API creates a Stripe Coupon + Promotion
--     Code → row is inserted with stripe_coupon_id + stripe_promo_id
--   - Stripe Promotion Code remains the source of truth; this table is a
--     fast mirror for the admin UI listing.
--   - Active toggle proxies stripe.promotionCodes.update({ active }).
--   - Delete proxies stripe.coupons.del (falling back to deactivate if
--     the coupon already has redemptions).
--
-- Pre-existing legacy rows had no Stripe linkage so they could never
-- function. We purge them (Q2=B). The promo_code_redemptions table is
-- kept intact in case any historic FK relationships matter.

-- Add Stripe sync columns and Stripe-required coupon attributes.
ALTER TABLE public.promo_codes
  ADD COLUMN IF NOT EXISTS stripe_coupon_id TEXT,
  ADD COLUMN IF NOT EXISTS stripe_promo_id TEXT,
  ADD COLUMN IF NOT EXISTS duration TEXT NOT NULL DEFAULT 'once'
    CHECK (duration IN ('once', 'forever')),
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'usd';

-- Fast lookups during webhook / admin reconciliation.
CREATE INDEX IF NOT EXISTS idx_promo_codes_stripe_coupon
  ON public.promo_codes (stripe_coupon_id);
CREATE INDEX IF NOT EXISTS idx_promo_codes_stripe_promo
  ON public.promo_codes (stripe_promo_id);

-- Each row will, going forward, always have a Stripe promo id.
-- Enforce it for new rows once cleanup below has run.
DELETE FROM public.promo_code_redemptions
  WHERE promo_code_id IN (
    SELECT id FROM public.promo_codes WHERE stripe_promo_id IS NULL
  );

DELETE FROM public.promo_codes
  WHERE stripe_promo_id IS NULL;

-- Lock new rows to the Stripe-synced model. Existing nullable rows were
-- removed above, so this is safe.
ALTER TABLE public.promo_codes
  ALTER COLUMN stripe_coupon_id SET NOT NULL,
  ALTER COLUMN stripe_promo_id  SET NOT NULL;

-- Unique constraints on the Stripe IDs to catch any accidental duplicate
-- mirror writes (Stripe rejects duplicate codes already, but defence in
-- depth is cheap here).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'promo_codes_stripe_promo_id_key'
  ) THEN
    ALTER TABLE public.promo_codes
      ADD CONSTRAINT promo_codes_stripe_promo_id_key UNIQUE (stripe_promo_id);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'promo_codes_stripe_coupon_id_key'
  ) THEN
    ALTER TABLE public.promo_codes
      ADD CONSTRAINT promo_codes_stripe_coupon_id_key UNIQUE (stripe_coupon_id);
  END IF;
END $$;
