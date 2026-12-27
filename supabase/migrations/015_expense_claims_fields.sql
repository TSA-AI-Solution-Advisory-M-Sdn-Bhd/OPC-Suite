-- ============================================================
-- Migration 015: Add expense-claim-specific fields to claims table
-- ============================================================

ALTER TABLE public.claims
  ADD COLUMN IF NOT EXISTS receipt_image_url  TEXT,
  ADD COLUMN IF NOT EXISTS merchant_name      TEXT,
  ADD COLUMN IF NOT EXISTS expense_date       DATE,
  ADD COLUMN IF NOT EXISTS expense_category   TEXT
    CHECK (expense_category IN (
      'meals','transport','accommodation','office_supplies',
      'entertainment','training','medical','mileage','communication','other'
    ));

CREATE INDEX IF NOT EXISTS idx_claims_expense_category
  ON public.claims(user_id, expense_category)
  WHERE claim_type = 'employee';
