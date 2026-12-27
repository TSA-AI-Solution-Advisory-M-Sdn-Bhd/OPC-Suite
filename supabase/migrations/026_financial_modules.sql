-- ====================================================
-- 026: recurring_expenses, fixed_assets, loans, loan_payments
-- ====================================================

-- Recurring Expenses
CREATE TABLE IF NOT EXISTS recurring_expenses (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name                  text NOT NULL,
  description           text,
  amount                numeric(14,2) NOT NULL DEFAULT 0,
  currency              text NOT NULL DEFAULT 'MYR',
  frequency             text NOT NULL DEFAULT 'monthly',
  category              text DEFAULT 'subscription',
  supplier_id           uuid REFERENCES suppliers(id) ON DELETE SET NULL,
  project_id            uuid REFERENCES projects(id) ON DELETE SET NULL,
  account_code          text,
  payment_method        text DEFAULT 'bank_transfer',
  start_date            date NOT NULL,
  end_date              date,
  next_due_date         date NOT NULL,
  last_processed_date   date,
  auto_create_payment   boolean NOT NULL DEFAULT true,
  auto_create_claim     boolean NOT NULL DEFAULT false,
  is_active             boolean NOT NULL DEFAULT true,
  notes                 text,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_re_user ON recurring_expenses(user_id);
CREATE INDEX IF NOT EXISTS idx_re_due  ON recurring_expenses(next_due_date) WHERE is_active = true;

ALTER TABLE recurring_expenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own recurring expenses"
  ON recurring_expenses FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Fixed Assets
CREATE TABLE IF NOT EXISTS fixed_assets (
  id                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  asset_number                text NOT NULL,
  name                        text NOT NULL,
  description                 text,
  category                    text DEFAULT 'equipment',
  location                    text,
  status                      text NOT NULL DEFAULT 'active',
  purchase_date               date NOT NULL,
  purchase_price              numeric(14,2) NOT NULL DEFAULT 0,
  currency                    text NOT NULL DEFAULT 'MYR',
  supplier_id                 uuid REFERENCES suppliers(id) ON DELETE SET NULL,
  useful_life_months          int NOT NULL DEFAULT 60,
  depreciation_method         text NOT NULL DEFAULT 'straight_line',
  residual_value              numeric(14,2) NOT NULL DEFAULT 0,
  accumulated_depreciation    numeric(14,2) NOT NULL DEFAULT 0,
  net_book_value              numeric(14,2) NOT NULL DEFAULT 0,
  last_depreciation_date      date,
  disposal_date               date,
  disposal_price              numeric(14,2),
  notes                       text,
  created_at                  timestamptz NOT NULL DEFAULT now(),
  updated_at                  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fa_user ON fixed_assets(user_id);

ALTER TABLE fixed_assets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own fixed assets"
  ON fixed_assets FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Loans
CREATE TABLE IF NOT EXISTS loans (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  loan_number           text NOT NULL,
  name                  text NOT NULL,
  lender                text NOT NULL,
  loan_type             text DEFAULT 'bank_loan',
  principal_amount      numeric(14,2) NOT NULL DEFAULT 0,
  interest_rate         numeric(6,4) NOT NULL DEFAULT 0,
  currency              text NOT NULL DEFAULT 'MYR',
  term_months           int NOT NULL DEFAULT 12,
  monthly_payment       numeric(14,2) NOT NULL DEFAULT 0,
  start_date            date NOT NULL,
  maturity_date         date,
  outstanding_balance   numeric(14,2) NOT NULL DEFAULT 0,
  total_interest_paid   numeric(14,2) NOT NULL DEFAULT 0,
  payment_day           int DEFAULT 1,
  account_code          text,
  status                text NOT NULL DEFAULT 'active',
  notes                 text,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_loans_user ON loans(user_id);

ALTER TABLE loans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own loans"
  ON loans FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Loan Payments
CREATE TABLE IF NOT EXISTS loan_payments (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id             uuid NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  user_id             uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  payment_date        date NOT NULL,
  amount              numeric(14,2) NOT NULL DEFAULT 0,
  principal_portion   numeric(14,2) NOT NULL DEFAULT 0,
  interest_portion    numeric(14,2) NOT NULL DEFAULT 0,
  remaining_balance   numeric(14,2) NOT NULL DEFAULT 0,
  notes               text,
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lp_loan ON loan_payments(loan_id);
CREATE INDEX IF NOT EXISTS idx_lp_user ON loan_payments(user_id);

ALTER TABLE loan_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own loan payments"
  ON loan_payments FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
