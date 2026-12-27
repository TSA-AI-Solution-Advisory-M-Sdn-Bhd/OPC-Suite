-- 038: Add stripe_customer_id column to user_subscriptions
-- This column exists at runtime but was missing from the original migration 008.

ALTER TABLE public.user_subscriptions
  ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT;

COMMENT ON COLUMN public.user_subscriptions.stripe_customer_id IS 'Stripe customer ID linked to this subscription';
