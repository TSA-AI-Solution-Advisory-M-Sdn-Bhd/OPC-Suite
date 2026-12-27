-- 044: User domain consistency hardening for billing/lifetime flow
-- Ensures auth.users -> user_profiles/user_subscriptions remain consistent.

-- Backfill missing user_profiles rows.
INSERT INTO public.user_profiles (id, full_name)
SELECT
  u.id,
  COALESCE(
    NULLIF(u.raw_user_meta_data ->> 'full_name', ''),
    NULLIF(u.raw_user_meta_data ->> 'display_name', ''),
    NULLIF(u.raw_user_meta_data ->> 'name', ''),
    split_part(u.email, '@', 1)
  ) AS full_name
FROM auth.users u
WHERE NOT EXISTS (
  SELECT 1 FROM public.user_profiles p WHERE p.id = u.id
);

-- Backfill missing subscription rows with explicit inactive status.
INSERT INTO public.user_subscriptions (
  user_id,
  plan_id,
  status,
  stripe_customer_id,
  stripe_subscription_id,
  current_period_end
)
SELECT
  u.id,
  NULL,
  'inactive',
  NULL,
  NULL,
  NULL
FROM auth.users u
WHERE NOT EXISTS (
  SELECT 1 FROM public.user_subscriptions s WHERE s.user_id = u.id
);

-- Clean orphaned rows that no longer map to auth.users.
DELETE FROM public.user_subscriptions us
WHERE NOT EXISTS (
  SELECT 1 FROM auth.users u WHERE u.id = us.user_id
);

DELETE FROM public.user_profiles up
WHERE NOT EXISTS (
  SELECT 1 FROM auth.users u WHERE u.id = up.id
);

-- Normalize null/blank status to inactive for consistent gating logic.
UPDATE public.user_subscriptions
SET status = 'inactive'
WHERE status IS NULL OR btrim(status) = '';

-- Keep only latest subscription row per user.
WITH ranked AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY user_id
      ORDER BY created_at DESC NULLS LAST, id DESC
    ) AS rn
  FROM public.user_subscriptions
)
DELETE FROM public.user_subscriptions us
USING ranked r
WHERE us.id = r.id
  AND r.rn > 1;

DO $$
BEGIN
  IF to_regclass('public.user_integrations') IS NOT NULL THEN
    -- Normalize legacy SMTP provider key to email_smtp used by current app.
    UPDATE public.user_integrations ui
    SET provider = 'email_smtp'
    WHERE provider = 'smtp'
      AND NOT EXISTS (
        SELECT 1
        FROM public.user_integrations existing
        WHERE existing.user_id = ui.user_id
          AND existing.provider = 'email_smtp'
      );

    DELETE FROM public.user_integrations ui
    WHERE NOT EXISTS (
      SELECT 1 FROM auth.users u WHERE u.id = ui.user_id
    );

    WITH ranked AS (
      SELECT
        id,
        ROW_NUMBER() OVER (
          PARTITION BY user_id, provider
          ORDER BY updated_at DESC NULLS LAST, created_at DESC NULLS LAST, id DESC
        ) AS rn
      FROM public.user_integrations
    )
    DELETE FROM public.user_integrations ui
    USING ranked r
    WHERE ui.id = r.id
      AND r.rn > 1;
  END IF;
END $$;

-- Deterministic lookup index for "latest user subscription" reads.
CREATE INDEX IF NOT EXISTS idx_user_subscriptions_user_created
  ON public.user_subscriptions(user_id, created_at DESC);

DO $$
DECLARE
  con RECORD;
BEGIN
  IF to_regclass('public.user_integrations') IS NULL THEN
    RETURN;
  END IF;

  -- Ensure deterministic lookup and uniqueness for integration records.
  CREATE INDEX IF NOT EXISTS idx_user_integrations_user_updated
    ON public.user_integrations(user_id, updated_at DESC);

  CREATE UNIQUE INDEX IF NOT EXISTS idx_user_integrations_user_provider_unique
    ON public.user_integrations(user_id, provider);

  ALTER TABLE public.user_integrations
    DROP CONSTRAINT IF EXISTS user_integrations_provider_check;

  ALTER TABLE public.user_integrations
    ADD CONSTRAINT user_integrations_provider_check
    CHECK (
      provider IN (
        'twilio',
        'whatsapp',
        'daily',
        'smtp',
        'email_smtp',
        'tracking_api',
        'pos_payment'
      )
    );

  -- Normalize user_integrations.user_id FK to auth.users for consistent domain ownership.
  FOR con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY (c.conkey)
    WHERE n.nspname = 'public'
      AND t.relname = 'user_integrations'
      AND c.contype = 'f'
      AND a.attname = 'user_id'
  LOOP
    EXECUTE format('ALTER TABLE public.user_integrations DROP CONSTRAINT IF EXISTS %I', con.conname);
  END LOOP;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'user_integrations'
      AND c.conname = 'user_integrations_user_id_auth_fkey'
  ) THEN
    ALTER TABLE public.user_integrations
      ADD CONSTRAINT user_integrations_user_id_auth_fkey
      FOREIGN KEY (user_id) REFERENCES auth.users(id)
      ON DELETE CASCADE
      NOT VALID;

    ALTER TABLE public.user_integrations
      VALIDATE CONSTRAINT user_integrations_user_id_auth_fkey;
  END IF;
END $$;

-- Ensure every new auth user gets required domain rows.
CREATE OR REPLACE FUNCTION public.handle_auth_user_domain_init()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_profiles (id, full_name)
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(NEW.raw_user_meta_data ->> 'full_name', ''),
      NULLIF(NEW.raw_user_meta_data ->> 'display_name', ''),
      NULLIF(NEW.raw_user_meta_data ->> 'name', ''),
      split_part(NEW.email, '@', 1)
    )
  )
  ON CONFLICT (id) DO NOTHING;

  IF NOT EXISTS (
    SELECT 1
    FROM public.user_subscriptions s
    WHERE s.user_id = NEW.id
  ) THEN
    INSERT INTO public.user_subscriptions (
      user_id,
      plan_id,
      status,
      stripe_customer_id,
      stripe_subscription_id,
      current_period_end
    )
    VALUES (
      NEW.id,
      NULL,
      'inactive',
      NULL,
      NULL,
      NULL
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_domain_init ON auth.users;
CREATE TRIGGER on_auth_user_domain_init
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_auth_user_domain_init();
