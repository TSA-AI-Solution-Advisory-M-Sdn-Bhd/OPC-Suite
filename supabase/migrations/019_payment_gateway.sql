-- 019: Payment Gateway configuration per user
-- Stores the user's selected payment gateway and credentials

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS payment_gateway_id TEXT,
  ADD COLUMN IF NOT EXISTS payment_gateway_credentials JSONB DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_user_profiles_payment_gateway
  ON public.user_profiles(payment_gateway_id);
