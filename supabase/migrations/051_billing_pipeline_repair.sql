-- =====================================================================
-- 051_billing_pipeline_repair.sql
--
-- Repairs the Stripe billing pipeline so that paying customers actually
-- end up with the entitlement they bought. Before this migration:
--
--   1. `handle_auth_user_domain_init` AFTER-INSERT trigger on auth.users
--      pre-created an `inactive` row in user_subscriptions for every new
--      account. The Stripe-first signup policy moved subscription writes
--      exclusively to the webhook, but this trigger was never updated, so
--      the inactive placeholder was always there before the webhook ran.
--
--   2. `user_subscriptions.plan_id` had a FK constraint to a
--      `subscription_plans` table whose IDs (monthly_49 / annual_490 / ...)
--      did NOT match the plan_id values written by the webhook
--      ('limited' / 'business' / 'pro'). Every webhook upsert silently
--      hit 23503 foreign_key_violation, but the code never checked the
--      error, so the webhook returned 200 to Stripe with the inactive
--      placeholder still in place.
--
--   3. There was no place to track add-on storage purchases. Every plan
--      defaulted to 5 GB and nothing updated `storage_quota_gb` based on
--      plan or add-on.
--
-- Also lays the groundwork for replacing the invite-email signup with a
-- magic-link redirect: a `post_checkout_tokens` table that the webhook
-- writes into and the post-checkout polling endpoint reads from.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Fix the auth.users insert trigger
-- ---------------------------------------------------------------------
-- Removes the inactive-subscription placeholder. Subscription rows are
-- now owned exclusively by the Stripe webhook (and the lifetime grant
-- RPC); the absence of any user_subscriptions row is the canonical
-- "this user hasn't paid yet" state, matching the comment that already
-- lives in lib/user/ensure-user-state.ts.
CREATE OR REPLACE FUNCTION public.handle_auth_user_domain_init()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.user_profiles (id, full_name)
  VALUES (NEW.id, COALESCE(
    NULLIF(NEW.raw_user_meta_data ->> 'full_name', ''),
    NULLIF(NEW.raw_user_meta_data ->> 'display_name', ''),
    NULLIF(NEW.raw_user_meta_data ->> 'name', ''),
    split_part(NEW.email, '@', 1)
  ))
  ON CONFLICT (id) DO NOTHING;

  -- Intentionally NOT inserting into public.user_subscriptions here.
  -- The Stripe webhook owns that table — see
  -- app/api/stripe/webhook/route.ts checkout.session.completed and
  -- customer.subscription.created handlers.

  RETURN NEW;
END;
$function$;


-- ---------------------------------------------------------------------
-- 2. Drop the plan_id FK that was rejecting every webhook upsert
-- ---------------------------------------------------------------------
-- `plan_id` is a free-form code that the application layer enumerates
-- ('business' / 'pro' / 'limited' / 'storage_addon'). The original
-- subscription_plans table holds price-tier rows that are unrelated to
-- these codes — keeping the FK forces them to be in sync, which they
-- never have been.
ALTER TABLE public.user_subscriptions
  DROP CONSTRAINT IF EXISTS user_subscriptions_plan_id_fkey;


-- ---------------------------------------------------------------------
-- 3. Storage add-on columns on user_profiles
-- ---------------------------------------------------------------------
-- `storage_quota_gb` stays as the plan's base allowance (5 for Business
-- and Limited, 20 for Pro). The webhook updates this when the main plan
-- changes. Add-on purchases live in `storage_addon_gb` and are tracked
-- separately so a plan change preserves the add-on quantity.
--
-- The user-facing "total quota" returned by /api/billing/storage is
-- simply `storage_quota_gb + storage_addon_gb`.
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS storage_addon_gb integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS storage_addon_subscription_id text;

COMMENT ON COLUMN public.user_profiles.storage_addon_gb IS
  'Additional GB purchased on top of plan base. Mirrors the quantity '
  'of the Stripe storage_addon subscription item.';
COMMENT ON COLUMN public.user_profiles.storage_addon_subscription_id IS
  'Stripe subscription id for the storage_addon line. Separate from the '
  'main plan subscription so each can be managed independently.';

CREATE INDEX IF NOT EXISTS user_profiles_storage_addon_subscription_idx
  ON public.user_profiles (storage_addon_subscription_id)
  WHERE storage_addon_subscription_id IS NOT NULL;


-- ---------------------------------------------------------------------
-- 4. post_checkout_tokens — magic-link delivery between webhook and page
-- ---------------------------------------------------------------------
-- After an anonymous Stripe checkout completes the webhook creates the
-- auth user and immediately generates a Supabase magic-link via
-- auth.admin.generateLink(). The action_link is stashed here keyed by
-- the Stripe customer id so that /auth/post-checkout (polling on the
-- session_id) can fetch it and redirect the browser straight into the
-- app — no "Accept the invite" email, no extra hop.
--
-- TTL 30 minutes is plenty for the polling page to grab it; cleanup is
-- done on read for rows whose expires_at has passed.
CREATE TABLE IF NOT EXISTS public.post_checkout_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stripe_customer_id text NOT NULL,
  stripe_session_id  text,
  user_id            uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  email              text,
  action_link        text NOT NULL,
  consumed_at        timestamptz,
  expires_at         timestamptz NOT NULL DEFAULT (now() + interval '30 minutes'),
  created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS post_checkout_tokens_customer_idx
  ON public.post_checkout_tokens (stripe_customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS post_checkout_tokens_session_idx
  ON public.post_checkout_tokens (stripe_session_id, created_at DESC)
  WHERE stripe_session_id IS NOT NULL;

-- Service-role only; never accessed by anon/authenticated clients.
-- The service-role key bypasses RLS so webhook / post-checkout-status
-- still work; this explicit deny-by-default policy makes the intent
-- clear and keeps the database linter happy.
ALTER TABLE public.post_checkout_tokens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "deny_all_post_checkout_tokens" ON public.post_checkout_tokens;
CREATE POLICY "deny_all_post_checkout_tokens"
  ON public.post_checkout_tokens
  FOR ALL
  TO public
  USING (false)
  WITH CHECK (false);


-- ---------------------------------------------------------------------
-- 5. Hosted-account data repair removed
--
-- An earlier revision of this file patched one production account and
-- two promo-code rows. That repair named a person, a user id, and live
-- Stripe object ids. It is not part of the schema. Fresh installs do
-- not need it. Databases that already applied the original file keep
-- that repair; do not re-run this migration.
-- ---------------------------------------------------------------------
