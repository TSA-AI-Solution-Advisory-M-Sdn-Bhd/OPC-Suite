-- ─── Orphan signup cleanup (Stripe-first signup safety net) ────────────────
-- After moving to Stripe-first signup, any auth.users row that doesn't have a
-- corresponding user_subscriptions row is an abandoned signup (Google OAuth
-- flow that never completed Stripe checkout, expired invite, etc). Reap them
-- after a 24-hour grace window so the database stays clean.
--
-- Scope guard:
--   • only reaps users older than 24 hours
--   • only reaps users with ZERO user_subscriptions rows (not even cancelled)
--   • skips admins (user_profiles.is_admin = true) — never auto-delete staff
--   • skips users with affiliate rows (active affiliates may be admin-created
--     without a paid subscription)

CREATE EXTENSION IF NOT EXISTS pg_cron;

CREATE OR REPLACE FUNCTION public.cleanup_orphan_signups()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deleted_count INT := 0;
  victim RECORD;
BEGIN
  FOR victim IN
    SELECT u.id
    FROM auth.users u
    LEFT JOIN public.user_profiles p ON p.id = u.id
    LEFT JOIN public.affiliates a ON a.user_id = u.id
    WHERE u.created_at < now() - INTERVAL '24 hours'
      AND NOT EXISTS (
        SELECT 1 FROM public.user_subscriptions s WHERE s.user_id = u.id
      )
      AND COALESCE(p.is_admin, false) = false
      AND a.id IS NULL
    LIMIT 200            -- bound work per run
  LOOP
    -- auth.users cascades to user_profiles via FK; explicitly clean any
    -- defensive rows that may have been written before the FK existed.
    DELETE FROM public.user_profiles WHERE id = victim.id;
    DELETE FROM auth.users WHERE id = victim.id;
    deleted_count := deleted_count + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'deleted_orphan_signups', deleted_count,
    'ran_at', now()
  );
END;
$$;

-- Re-schedule idempotently: unschedule any previous version, then schedule.
DO $$
DECLARE
  existing_jobid BIGINT;
BEGIN
  SELECT jobid INTO existing_jobid FROM cron.job WHERE jobname = 'orphan-signup-cleanup';
  IF existing_jobid IS NOT NULL THEN
    PERFORM cron.unschedule(existing_jobid);
  END IF;

  PERFORM cron.schedule(
    'orphan-signup-cleanup',
    '30 4 * * *',          -- 04:30 UTC daily (offset from existing MCP cleanup at 03:15)
    $job$ SELECT public.cleanup_orphan_signups(); $job$
  );
END $$;

REVOKE ALL ON FUNCTION public.cleanup_orphan_signups() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_orphan_signups() TO service_role;
