-- ============================================================
-- Migration 056: Allow user-defined expense categories
-- ============================================================
-- Migration 015 locked `claims.expense_category` to 10 built-in values via
-- a CHECK constraint. The Expense Claims settings page now lets users add
-- their own categories (e.g. `client_gifts`, `parking`, `software`), so the
-- legacy whitelist would reject any custom value at insert time.
--
-- We drop the strict whitelist and replace it with a lightweight format
-- guard that matches the lower_snake_case normalisation done client-side:
-- 1-50 chars of [a-z0-9_]. NULL stays valid because the column is optional.

ALTER TABLE public.claims
  DROP CONSTRAINT IF EXISTS claims_expense_category_check;

ALTER TABLE public.claims
  ADD CONSTRAINT claims_expense_category_format
  CHECK (
    expense_category IS NULL
    OR expense_category ~ '^[a-z0-9_]{1,50}$'
  );

-- Keep the existing partial index — it's still useful for filtering
-- employee claims by category on the dashboard.
