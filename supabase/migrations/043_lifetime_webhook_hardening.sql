-- 043: Lifetime concurrency + Stripe webhook idempotency hardening

-- Ensure user_subscriptions upsert target is uniquely constrained.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname = 'idx_user_subscriptions_user_unique'
  ) THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.user_subscriptions
      GROUP BY user_id
      HAVING COUNT(*) > 1
      LIMIT 1
    ) THEN
      CREATE UNIQUE INDEX idx_user_subscriptions_user_unique
        ON public.user_subscriptions(user_id);
    ELSE
      RAISE NOTICE 'Skipped unique index on user_subscriptions(user_id) due to duplicate user rows.';
    END IF;
  END IF;
END $$;

-- Stronger count/filter performance for limited plan availability.
CREATE INDEX IF NOT EXISTS idx_user_subscriptions_limited_active
  ON public.user_subscriptions(plan_id, status)
  WHERE plan_id = 'limited';

-- Webhook event idempotency table.
CREATE TABLE IF NOT EXISTS public.stripe_webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processing'
    CHECK (status IN ('processing', 'processed', 'failed')),
  error_message TEXT,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stripe_webhook_events_status_updated
  ON public.stripe_webhook_events(status, updated_at DESC);

-- Atomic grant for limited lifetime entitlement to prevent oversell races.
CREATE OR REPLACE FUNCTION public.grant_limited_lifetime_access(
  p_user_id UUID,
  p_stripe_customer_id TEXT,
  p_total INTEGER DEFAULT 10000
)
RETURNS TABLE (
  granted BOOLEAN,
  sold INTEGER,
  remaining INTEGER,
  reason TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sold INTEGER := 0;
  v_plan_id TEXT;
  v_status TEXT;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN QUERY SELECT false, 0, GREATEST(p_total, 0), 'missing_user';
    RETURN;
  END IF;

  -- Serialize lifetime grants across workers.
  PERFORM pg_advisory_xact_lock(hashtext('opc_limited_lifetime_lock'));

  SELECT us.plan_id, us.status
    INTO v_plan_id, v_status
  FROM public.user_subscriptions us
  WHERE us.user_id = p_user_id
  LIMIT 1;

  SELECT COUNT(*)::INTEGER
    INTO v_sold
  FROM public.user_subscriptions us
  WHERE us.plan_id = 'limited'
    AND us.status IN ('lifetime', 'active', 'trialing');

  IF v_plan_id = 'limited' AND v_status IN ('lifetime', 'active', 'trialing') THEN
    RETURN QUERY
    SELECT true, v_sold, GREATEST(p_total - v_sold, 0), 'already_granted';
    RETURN;
  END IF;

  IF v_sold >= p_total THEN
    RETURN QUERY
    SELECT false, v_sold, 0, 'sold_out';
    RETURN;
  END IF;

  INSERT INTO public.user_subscriptions (
    user_id,
    stripe_customer_id,
    plan_id,
    status,
    stripe_subscription_id,
    current_period_end
  )
  VALUES (
    p_user_id,
    p_stripe_customer_id,
    'limited',
    'lifetime',
    NULL,
    NULL
  )
  ON CONFLICT (user_id) DO UPDATE SET
    stripe_customer_id = COALESCE(EXCLUDED.stripe_customer_id, public.user_subscriptions.stripe_customer_id),
    plan_id = 'limited',
    status = 'lifetime',
    stripe_subscription_id = NULL,
    current_period_end = NULL;

  v_sold := v_sold + 1;

  RETURN QUERY
  SELECT true, v_sold, GREATEST(p_total - v_sold, 0), 'granted';
END;
$$;
