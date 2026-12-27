-- =============================================================================
-- Remove the admin panel, Help & Support tickets and the Stripe-subscription
-- leftovers.
--
-- The app no longer has an /admin area, support tickets, an affiliate
-- program, promo codes or paid subscriptions. This migration removes the
-- database objects that only those features used.
--
-- Kept on purpose:
--   * user_subscriptions / subscriptions / subscription_plans /
--     stripe_webhook_events — historical billing records, no longer read or
--     written by the app.
--   * account_deletions — the self-serve deletion audit log is still written.
--   * user_profiles.storage_quota_gb — still enforced on uploads (default 5 GB).
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Stop the orphan-signup reaper (migration 049).
--
-- It deleted every account older than 24 hours that had no user_subscriptions
-- row. Without billing, no account ever gets one, so leaving the job in place
-- would delete every new user the next day.
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid)
    FROM cron.job
    WHERE jobname = 'orphan-signup-cleanup';
  END IF;
END $$;

DROP FUNCTION IF EXISTS public.cleanup_orphan_signups();


-- -----------------------------------------------------------------------------
-- 2. Drop every RLS policy that grants access through user_profiles.is_admin.
--
-- These are the "Admins …" policies on support tickets, ticket messages,
-- ticket attachments, the support storage bucket, subscription plans, webhook
-- events, platform settings and promo codes. Other owner policies are
-- untouched (the support ones go in section 4).
-- Matching on the policy expression (rather than a hard-coded list) also
-- catches policies that were added by hand outside the migrations.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname IN ('public', 'storage')
      AND (
        COALESCE(qual, '')       ~* 'user_profiles[\s\S]*is_admin'
        OR COALESCE(with_check, '') ~* 'user_profiles[\s\S]*is_admin'
      )
  LOOP
    RAISE NOTICE 'Dropping admin policy % on %.%', pol.policyname, pol.schemaname, pol.tablename;
    EXECUTE format('DROP POLICY %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  END LOOP;
END $$;


-- -----------------------------------------------------------------------------
-- 3. Drop admin-only and admin-managed tables.
--
-- Order matters for the foreign keys between them; none of the remaining
-- tables reference these.
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS public.admin_api_keys;
DROP TABLE IF EXISTS public.admin_notifications;
DROP TABLE IF EXISTS public.admin_users;

DROP TABLE IF EXISTS public.platform_settings_history;
DROP TABLE IF EXISTS public.platform_settings;

DROP TABLE IF EXISTS public.promo_code_redemptions;
DROP TABLE IF EXISTS public.promo_codes;

DROP TABLE IF EXISTS public.affiliate_payouts;
DROP TABLE IF EXISTS public.affiliate_referrals;
DROP TABLE IF EXISTS public.affiliates;

DROP TABLE IF EXISTS public.user_invite_tokens;


-- -----------------------------------------------------------------------------
-- 4. Help & Support tickets.
--
-- The tables go; the `support` storage bucket loses its policies so nobody can
-- read or write it any more. Supabase does not allow deleting storage objects
-- or buckets from SQL, so empty and delete the bucket from the dashboard
-- (Storage → support) or with the Storage API afterwards.
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS public.support_ticket_attachments;
DROP TABLE IF EXISTS public.support_ticket_messages;
DROP TABLE IF EXISTS public.support_tickets;

DROP POLICY IF EXISTS "Users upload own support files" ON storage.objects;
DROP POLICY IF EXISTS "Users read own support files"   ON storage.objects;
DROP POLICY IF EXISTS "Users delete own support files" ON storage.objects;


-- -----------------------------------------------------------------------------
-- 5. Drop the admin columns on user_profiles.
--
-- is_admin gated the /admin area; must_change_password forced users created
-- from the admin panel to replace their temporary password (migration 063).
-- No CASCADE: if anything still depends on these columns the migration fails
-- loudly instead of silently dropping it.
-- -----------------------------------------------------------------------------
DROP INDEX IF EXISTS public.idx_user_profiles_must_change_password;

ALTER TABLE public.user_profiles
  DROP COLUMN IF EXISTS must_change_password,
  DROP COLUMN IF EXISTS is_admin;
