-- 062_user_invite_tokens.sql
--
-- Backs the short-link redirect at `/i/[id]` so admins can hand out invite
-- links like `https://app.example.com/i/AbC123Xy12` (~32 chars) instead of the
-- raw 250-char Supabase auth verify URL that `auth.admin.generateLink()`
-- returns.
--
-- The flow mirrors `post_checkout_tokens` (migration 051):
--   1. /api/admin/users generates the long Supabase magic link, then inserts
--      a row here keyed by a short URL-safe id.
--   2. The admin copies https://app/i/<short-id> from the dialog and shares it.
--   3. /i/[id]/route.ts looks up the row, marks it consumed, and 302-redirects
--      to the long Supabase action_link.
--
-- The table is service-role only — the lookup / consume happens via the admin
-- client, never directly from the browser. RLS denies all anon/authenticated
-- access for defense in depth.

CREATE TABLE IF NOT EXISTS public.user_invite_tokens (
  -- Short URL-safe id. App generates this with crypto.randomBytes; PRIMARY
  -- KEY is enough to surface duplicates so the API can retry on collision.
  id          TEXT PRIMARY KEY,
  user_id     UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  -- The full Supabase magic link returned by auth.admin.generateLink. Stored
  -- as-is so the redirect handler can hand it back verbatim.
  action_link TEXT NOT NULL,
  consumed_at TIMESTAMPTZ,
  expires_at  TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '24 hours'),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- The admin who issued this invite. NULL means "issued by the system" (e.g.
  -- future Stripe-first signup short-link if we ever migrate that flow here).
  created_by  UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_user_invite_tokens_user
  ON public.user_invite_tokens (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_invite_tokens_expires
  ON public.user_invite_tokens (expires_at)
  WHERE consumed_at IS NULL;

ALTER TABLE public.user_invite_tokens ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'user_invite_tokens'
      AND policyname = 'deny_all_user_invite_tokens'
  ) THEN
    EXECUTE $policy$
      CREATE POLICY "deny_all_user_invite_tokens"
        ON public.user_invite_tokens
        FOR ALL
        TO public
        USING (false)
        WITH CHECK (false);
    $policy$;
  END IF;
END $$;
