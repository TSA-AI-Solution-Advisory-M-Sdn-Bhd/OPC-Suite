-- ─── MCP audit log retention + agent task pruning ───────────────────────
-- Keeps mcp_tool_calls bounded so the Usage view stays fast and storage
-- stays predictable. Runs nightly via pg_cron.

CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Idempotent cleanup function.
-- - mcp_tool_calls: keep last 90 days (audit window matches what we surface in UI)
-- - agent_tasks:    keep done/cancelled tasks for 180 days, then drop
CREATE OR REPLACE FUNCTION public.cleanup_mcp_audit()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deleted_calls INT := 0;
  deleted_tasks INT := 0;
BEGIN
  WITH d AS (
    DELETE FROM mcp_tool_calls
    WHERE created_at < now() - INTERVAL '90 days'
    RETURNING 1
  )
  SELECT count(*) INTO deleted_calls FROM d;

  WITH d AS (
    DELETE FROM agent_tasks
    WHERE status IN ('done', 'cancelled')
      AND COALESCE(completed_at, updated_at) < now() - INTERVAL '180 days'
    RETURNING 1
  )
  SELECT count(*) INTO deleted_tasks FROM d;

  RETURN jsonb_build_object(
    'deleted_mcp_tool_calls', deleted_calls,
    'deleted_agent_tasks', deleted_tasks,
    'ran_at', now()
  );
END;
$$;

-- Re-schedule idempotently: unschedule any previous version, then schedule.
DO $$
DECLARE
  existing_jobid BIGINT;
BEGIN
  SELECT jobid INTO existing_jobid FROM cron.job WHERE jobname = 'mcp-audit-cleanup';
  IF existing_jobid IS NOT NULL THEN
    PERFORM cron.unschedule(existing_jobid);
  END IF;

  PERFORM cron.schedule(
    'mcp-audit-cleanup',
    '15 3 * * *',          -- 03:15 UTC daily
    $job$ SELECT public.cleanup_mcp_audit(); $job$
  );
END $$;

REVOKE ALL ON FUNCTION public.cleanup_mcp_audit() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_mcp_audit() TO service_role;
