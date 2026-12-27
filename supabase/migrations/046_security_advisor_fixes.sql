-- 046: Security Advisor remediation
--
-- Addresses the following Supabase Database Linter findings:
--   ERRORS
--     - security_definer_view  : public.credit_balance
--     - rls_disabled_in_public : public.promo_codes,
--                                 public.promo_code_redemptions,
--                                 public.subscription_plans,
--                                 public.stripe_webhook_events
--   WARNINGS
--     - function_search_path_mutable        (14 functions)
--     - anon_security_definer_function_executable          (5 functions)
--     - authenticated_security_definer_function_executable (5 functions)
--     - extension_in_public                                (pg_net only;
--       `vector` is intentionally kept in `public` because every embedding
--       column references it unqualified.)
--   INFO
--     - rls_enabled_no_policy : public.platform_settings
--
-- Cannot be fixed via SQL (operator action required in Supabase Dashboard):
--     - auth_leaked_password_protection      → enable in Auth → Password.
--
-- This migration is idempotent.

-- ============================================================
-- 1. Replace credit_balance view with security_invoker
-- ============================================================
-- credit_ledger only exists on databases that ran the retired billing
-- product (20260912020000 drops both); skip the view everywhere else.
DROP VIEW IF EXISTS public.credit_balance;
DO $$
BEGIN
  IF to_regclass('public.credit_ledger') IS NOT NULL THEN
    EXECUTE $v$
      CREATE VIEW public.credit_balance
      WITH (security_invoker = true) AS
      SELECT
        user_id,
        (COALESCE(SUM(amount), 0::bigint))::integer AS balance
      FROM public.credit_ledger
      GROUP BY user_id
    $v$;
    GRANT SELECT ON public.credit_balance TO authenticated;
  END IF;
END $$;

-- ============================================================
-- 2. Enable RLS + policies on previously-unprotected public tables
-- ============================================================

-- promo_codes ------------------------------------------------
ALTER TABLE public.promo_codes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage promo codes"        ON public.promo_codes;
DROP POLICY IF EXISTS "Users view active promo codes"    ON public.promo_codes;

CREATE POLICY "Admins manage promo codes"
  ON public.promo_codes FOR ALL
  USING  (EXISTS (SELECT 1 FROM public.user_profiles
                  WHERE id = auth.uid() AND is_admin = true))
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_profiles
                      WHERE id = auth.uid() AND is_admin = true));

CREATE POLICY "Users view active promo codes"
  ON public.promo_codes FOR SELECT
  USING (
    is_active = true
    AND (valid_until IS NULL OR valid_until > now())
  );

-- promo_code_redemptions ------------------------------------
ALTER TABLE public.promo_code_redemptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage redemptions"          ON public.promo_code_redemptions;
DROP POLICY IF EXISTS "Users insert own redemptions"       ON public.promo_code_redemptions;
DROP POLICY IF EXISTS "Users view own redemptions"         ON public.promo_code_redemptions;

CREATE POLICY "Admins manage redemptions"
  ON public.promo_code_redemptions FOR ALL
  USING  (EXISTS (SELECT 1 FROM public.user_profiles
                  WHERE id = auth.uid() AND is_admin = true))
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_profiles
                      WHERE id = auth.uid() AND is_admin = true));

CREATE POLICY "Users insert own redemptions"
  ON public.promo_code_redemptions FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users view own redemptions"
  ON public.promo_code_redemptions FOR SELECT
  USING (user_id = auth.uid());

-- subscription_plans ---------------------------------------
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read subscription plans" ON public.subscription_plans;
DROP POLICY IF EXISTS "Admins manage subscription plans" ON public.subscription_plans;

CREATE POLICY "Public read subscription plans"
  ON public.subscription_plans FOR SELECT
  USING (true);

CREATE POLICY "Admins manage subscription plans"
  ON public.subscription_plans FOR ALL
  USING  (EXISTS (SELECT 1 FROM public.user_profiles
                  WHERE id = auth.uid() AND is_admin = true))
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_profiles
                      WHERE id = auth.uid() AND is_admin = true));

-- stripe_webhook_events ------------------------------------
-- Written/read by the Stripe webhook handler running with
-- service_role only; no client should ever touch this table.
ALTER TABLE public.stripe_webhook_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read webhook events" ON public.stripe_webhook_events;

CREATE POLICY "Admins read webhook events"
  ON public.stripe_webhook_events FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.user_profiles
                 WHERE id = auth.uid() AND is_admin = true));

REVOKE ALL ON public.stripe_webhook_events FROM anon, authenticated;

-- ============================================================
-- 3. Add policies to platform_settings (RLS already enabled,
--    but no policy existed, which silently blocks all reads).
-- ============================================================
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage platform settings" ON public.platform_settings;

CREATE POLICY "Admins manage platform settings"
  ON public.platform_settings FOR ALL
  USING  (EXISTS (SELECT 1 FROM public.user_profiles
                  WHERE id = auth.uid() AND is_admin = true))
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_profiles
                      WHERE id = auth.uid() AND is_admin = true));

-- ============================================================
-- 4. Pin search_path on mutable functions (14)
--    Safe-pin to (public, pg_catalog). Functions that reference
--    auth.* or extensions.* schemas explicitly use fully-qualified
--    names already, so this does not break behavior.
-- ============================================================
DO $$
DECLARE
  fn_record RECORD;
  fn_names  text[] := ARRAY[
    'update_updated_at_erp',
    'update_updated_at_pos_claims',
    'update_documents_updated_at',
    'update_service_jobs_updated_at',
    'update_projects_updated_at',
    'search_documents',
    'update_project_tasks_updated_at',
    'update_project_cost_items_updated_at',
    'update_updated_at_column',
    'increment_storage_used',
    'search_products',
    '_bump_updated_at',
    'update_updated_at',
    'match_contact_rag',
    'match_product_rag',
    'notify_support_ticket'
  ];
  fn_name text;
BEGIN
  FOREACH fn_name IN ARRAY fn_names LOOP
    FOR fn_record IN
      SELECT p.oid::regprocedure AS sig
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.proname = fn_name
    LOOP
      EXECUTE format(
        'ALTER FUNCTION %s SET search_path = public, pg_catalog',
        fn_record.sig
      );
    END LOOP;
  END LOOP;
END $$;

-- ============================================================
-- 5. Lock down SECURITY DEFINER functions
--    - Revoke EXECUTE from anon/authenticated for functions
--      that should never be exposed as REST RPCs.
--    - Keep anon EXECUTE on `create_confirmed_user` since the
--      register page intentionally calls it via PostgREST.
-- ============================================================

-- Trigger functions (never expected to be called via RPC).
REVOKE EXECUTE ON FUNCTION public.handle_new_user()             FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.handle_auth_user_domain_init() FROM anon, authenticated, PUBLIC;

-- Server-only RPCs (called with service_role / admin client).
REVOKE EXECUTE ON FUNCTION public.grant_limited_lifetime_access(uuid, text, integer)
  FROM anon, authenticated, PUBLIC;

-- Storage RPC: called from server routes using the user's JWT.
-- Anon never has business calling it. Keep authenticated.
REVOKE EXECUTE ON FUNCTION public.increment_storage_used(uuid, bigint) FROM anon, PUBLIC;

-- Signup RPC: anon must keep EXECUTE (the register page uses it
-- to create the user). authenticated does not need it.
REVOKE EXECUTE ON FUNCTION public.create_confirmed_user(text, text, text)
  FROM authenticated, PUBLIC;
GRANT  EXECUTE ON FUNCTION public.create_confirmed_user(text, text, text) TO anon;

-- ============================================================
-- 6. Extensions in `public` schema
--    Both `vector` and `pg_net` are flagged by the advisor, but
--    neither can be moved safely:
--      * `vector` is referenced by every embedding column
--        (`vector(1536)`) and ivfflat index across the schema;
--        moving it would require rewriting dozens of table
--        definitions.
--      * `pg_net` does not support ALTER EXTENSION ... SET SCHEMA
--        (Postgres raises 0A000). The only alternatives are
--        DROP + recreate in another schema (drops dependents) or
--        leaving it where Supabase installs it by default.
--    We accept these two warnings rather than risk schema damage.
-- ============================================================
