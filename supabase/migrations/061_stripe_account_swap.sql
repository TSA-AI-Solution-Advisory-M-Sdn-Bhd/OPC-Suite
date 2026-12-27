-- 061_stripe_account_swap.sql
--
-- Adds infrastructure for the "Switch Stripe Account" admin flow:
--
-- 1. `platform_settings_history` — append-only audit log of every stripe_*
--    setting that was overwritten when an admin pressed "Switch Account",
--    so a botched swap can be rolled back manually by reading the JSON
--    snapshot.
--
-- 2. `user_subscriptions.stripe_account_id` — labels every existing
--    subscription with the Stripe account id it was created on. After a
--    swap, the new account is recorded for fresh subscriptions while old
--    rows keep their prior account id, which is what the
--    /admin/stripe-reconcile "Stranded customers" tab uses to surface
--    customers still billed on a previous account.

CREATE TABLE IF NOT EXISTS public.platform_settings_history (
  id BIGSERIAL PRIMARY KEY,
  -- A short tag describing what triggered the snapshot, e.g. "stripe_swap".
  reason TEXT NOT NULL,
  -- Free-form JSON of the previous platform_settings rows we replaced.
  -- Keys mirror platform_settings.key; values mirror platform_settings.value.
  -- Secrets are stored as-is here (NOT masked) because this table is
  -- intentionally only readable by the service role / admin RPC paths.
  snapshot JSONB NOT NULL,
  -- Optional human-readable note (e.g. "switched from acct_old to acct_new").
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_platform_settings_history_reason
  ON public.platform_settings_history (reason, created_at DESC);

ALTER TABLE public.platform_settings_history ENABLE ROW LEVEL SECURITY;

-- Lock down direct SELECT — only service role / admin RPCs should read this.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'platform_settings_history'
      AND policyname = 'admins read history'
  ) THEN
    EXECUTE $policy$
      CREATE POLICY "admins read history"
        ON public.platform_settings_history
        FOR SELECT
        USING (
          EXISTS (
            SELECT 1 FROM public.user_profiles up
            WHERE up.id = auth.uid()
              AND COALESCE(up.is_admin, false) = true
          )
        );
    $policy$;
  END IF;
END $$;

-- ─── user_subscriptions.stripe_account_id ────────────────────────────
ALTER TABLE public.user_subscriptions
  ADD COLUMN IF NOT EXISTS stripe_account_id TEXT NULL;

COMMENT ON COLUMN public.user_subscriptions.stripe_account_id IS
  'Stripe account (acct_*) the subscription was originally provisioned on. Used by /admin/stripe-reconcile to surface customers still billed on a previous account after an admin Stripe-account swap.';

CREATE INDEX IF NOT EXISTS idx_user_subscriptions_stripe_account
  ON public.user_subscriptions (stripe_account_id)
  WHERE stripe_account_id IS NOT NULL;
