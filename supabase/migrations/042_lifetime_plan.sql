-- 042: Lifetime plan support
-- Add index for efficient plan_id counting (used for limited plan availability check)

CREATE INDEX IF NOT EXISTS idx_user_subscriptions_plan_id
  ON public.user_subscriptions(plan_id);

-- Add lifetime status to user_integrations provider check if needed
-- (No schema change needed; existing user_subscriptions table supports plan_id = 'limited')
