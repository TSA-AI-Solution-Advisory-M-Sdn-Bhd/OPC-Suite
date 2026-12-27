-- 063_must_change_password.sql
--
-- Adds the `must_change_password` flag to `user_profiles`. The flag is set
-- when an admin provisions an account via /api/admin/users (which now
-- hands the admin a one-shot temporary password to forward to the user
-- instead of a long Supabase magic link). On first login, middleware
-- forces the user to /auth/set-password where they set their own
-- password and the flag is cleared.
--
-- Default is FALSE so every existing row remains unaffected — only
-- newly-provisioned users get gated.

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false;

-- Partial index: middleware reads this on every authenticated request,
-- so we want a fast lookup for the (rare) `true` case without paying for
-- a full B-tree on the (overwhelmingly common) `false` case.
CREATE INDEX IF NOT EXISTS idx_user_profiles_must_change_password
  ON public.user_profiles (id)
  WHERE must_change_password = true;
