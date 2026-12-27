-- ─────────────────────────────────────────────────────────────────────────
-- Migration 067 · Bring `pipelines` under explicit version control + RLS
-- ─────────────────────────────────────────────────────────────────────────
-- Earlier migrations created `public.pipelines` ad-hoc to satisfy the
-- pipeline_stages.pipeline_id FK. The Settings → Pipeline page now writes
-- to it directly, so we promote it to a fully documented table:
--   • track `updated_at`
--   • enforce `unique(user_id, name)` so the OPC "default <type>" pipelines
--     never duplicate
--   • tighten the existing `Users own pipelines` policy with a WITH CHECK
--   • add table/column comments for ops
-- All operations are guarded with IF [NOT] EXISTS so the migration is
-- idempotent across environments that already partially applied earlier
-- inline DDL.
-- ─────────────────────────────────────────────────────────────────────────

-- No migration created the table itself; databases that already have it
-- skip these statements.
CREATE TABLE IF NOT EXISTS public.pipelines (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name        text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.pipelines ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pipeline_stages
  ADD COLUMN IF NOT EXISTS pipeline_id uuid REFERENCES public.pipelines(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS position    integer NOT NULL DEFAULT 0;

-- Track update timestamps for parity with the rest of the schema.
ALTER TABLE public.pipelines
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE OR REPLACE FUNCTION public.set_pipelines_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS pipelines_set_updated_at ON public.pipelines;
CREATE TRIGGER pipelines_set_updated_at
  BEFORE UPDATE ON public.pipelines
  FOR EACH ROW
  EXECUTE FUNCTION public.set_pipelines_updated_at();

-- Earlier saves were not idempotent and a few users now have duplicate
-- "default lead/deal/sales_order" pipelines. Reparent any stages onto the
-- pipeline that currently owns the most stages (tie-break: oldest), then
-- drop the empty siblings before adding the unique index.
WITH ranked AS (
  SELECT
    p.id,
    p.user_id,
    p.name,
    COALESCE(s.stage_count, 0) AS stage_count,
    p.created_at,
    ROW_NUMBER() OVER (
      PARTITION BY p.user_id, p.name
      ORDER BY COALESCE(s.stage_count, 0) DESC, p.created_at ASC
    ) AS rn
  FROM public.pipelines p
  LEFT JOIN (
    SELECT pipeline_id, COUNT(*) AS stage_count
    FROM public.pipeline_stages
    GROUP BY pipeline_id
  ) s ON s.pipeline_id = p.id
),
keepers AS (SELECT id, user_id, name FROM ranked WHERE rn = 1),
losers AS (
  SELECT r.id AS loser_id, k.id AS keeper_id
  FROM ranked r
  JOIN keepers k ON k.user_id = r.user_id AND k.name = r.name
  WHERE r.rn > 1
)
UPDATE public.pipeline_stages ps
SET pipeline_id = losers.keeper_id
FROM losers
WHERE ps.pipeline_id = losers.loser_id;

DELETE FROM public.pipelines p
USING (
  SELECT id
  FROM (
    SELECT id, ROW_NUMBER() OVER (
      PARTITION BY user_id, name
      ORDER BY (
        SELECT COUNT(*) FROM public.pipeline_stages s WHERE s.pipeline_id = pipelines.id
      ) DESC, created_at ASC
    ) AS rn
    FROM public.pipelines
  ) ranked
  WHERE rn > 1
) dupes
WHERE p.id = dupes.id;

-- Prevent duplicate "default lead" / "default deal" / "default sales_order"
-- rows from racing inserts when users hit Save twice quickly.
CREATE UNIQUE INDEX IF NOT EXISTS pipelines_user_id_name_key
  ON public.pipelines (user_id, name);

-- Tighten the catch-all policy so writes also pass the user-id check.
DROP POLICY IF EXISTS "Users own pipelines" ON public.pipelines;
CREATE POLICY "Users own pipelines"
  ON public.pipelines
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

COMMENT ON TABLE public.pipelines IS
  'Per-user named pipelines. OPC users typically have three rows: "default lead", "default deal", "default sales_order".';
COMMENT ON COLUMN public.pipelines.name IS
  'Pipeline label. Combined with user_id this is unique so a user cannot have two pipelines with the same name.';
COMMENT ON COLUMN public.pipelines.updated_at IS
  'Auto-maintained by trigger pipelines_set_updated_at.';
