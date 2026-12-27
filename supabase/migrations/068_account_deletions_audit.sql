-- ─────────────────────────────────────────────────────────────────────────
-- Migration 068 · Account self-deletion audit log
-- ─────────────────────────────────────────────────────────────────────────
-- Self-serve "Delete my account" lives in the Billing page. The flow hard
-- deletes auth.users (cascading every domain table via ON DELETE CASCADE)
-- so once it runs we have *zero* trace of the user. This table captures a
-- minimal forensic record before the cascade so that:
--
--   1. We can prove a deletion was authorised when a user later claims
--      "I never asked you to delete my account / lose my Stripe history".
--   2. Finance can reconcile cancelled Stripe subscriptions to a real
--      deletion event (vs. a webhook glitch).
--   3. We have a record of lifetime customers who self-deleted (their
--      one-time payment is non-refundable but support may still want to
--      see the audit trail).
--
-- Notes:
--   • `user_id` is intentionally NOT a FK — the user row is gone by the
--     time anyone reads this table.
--   • Inserts happen with the service-role key from the API route, so RLS
--     is enabled-but-empty for non-admins. Admins read via service-role
--     too. This keeps the audit immutable from regular sessions.
-- ─────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.account_deletions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  email text,
  full_name text,
  -- Snapshot of the subscription at deletion time (best-effort).
  plan_id text,
  subscription_status text,
  stripe_customer_id text,
  stripe_subscription_id text,
  stripe_cancelled boolean NOT NULL DEFAULT false,
  storage_used_bytes bigint,
  document_count integer,
  -- Free-text reason captured from the confirmation modal (optional).
  reason text,
  -- Source of the action: "self" (Billing page) vs "admin" (Admin Users).
  initiated_by text NOT NULL DEFAULT 'self'
    CHECK (initiated_by IN ('self', 'admin')),
  -- Forensic context.
  ip_address text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS account_deletions_user_id_idx
  ON public.account_deletions (user_id);
CREATE INDEX IF NOT EXISTS account_deletions_email_idx
  ON public.account_deletions (email);
CREATE INDEX IF NOT EXISTS account_deletions_created_at_idx
  ON public.account_deletions (created_at DESC);

ALTER TABLE public.account_deletions ENABLE ROW LEVEL SECURITY;

-- No public-facing policies on purpose. Service-role bypasses RLS, so
-- the API route can insert/read freely; everything else gets nothing.
-- If we ever need an admin UI we can add a `is_admin = true` SELECT
-- policy in a follow-up migration.

COMMENT ON TABLE public.account_deletions IS
  'Append-only audit log of account deletions (self-serve from Billing or admin-driven). Written before auth.users cascade deletion.';
COMMENT ON COLUMN public.account_deletions.initiated_by IS
  'self = user clicked Delete in Billing; admin = removed via Admin > Users.';
COMMENT ON COLUMN public.account_deletions.stripe_cancelled IS
  'True when the API successfully cancelled the active Stripe subscription before deletion.';
