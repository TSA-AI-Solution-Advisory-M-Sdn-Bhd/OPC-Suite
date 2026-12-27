-- Bank Statement Reconciliation tables

CREATE TABLE IF NOT EXISTS bank_statements (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id),
  bank_name TEXT,
  account_number TEXT,
  file_name TEXT NOT NULL,
  file_url TEXT,
  period_from DATE,
  period_to DATE,
  currency TEXT DEFAULT 'MYR',
  total_transactions INT DEFAULT 0,
  matched_count INT DEFAULT 0,
  unmatched_count INT DEFAULT 0,
  status TEXT DEFAULT 'pending_review'
    CHECK (status IN ('processing','pending_review','completed','failed')),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bank_transactions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id),
  statement_id UUID NOT NULL REFERENCES bank_statements(id) ON DELETE CASCADE,
  transaction_date DATE NOT NULL,
  description TEXT NOT NULL,
  reference TEXT,
  amount NUMERIC(15,2) NOT NULL,
  balance NUMERIC(15,2),
  match_status TEXT DEFAULT 'unmatched'
    CHECK (match_status IN ('matched','suggested','unmatched','confirmed','ignored')),
  matched_payment_id UUID REFERENCES payment_records(id),
  matched_journal_id UUID REFERENCES journal_entries(id),
  confidence NUMERIC(3,2),
  confirmed_account_id UUID REFERENCES accounts(id),
  confirmed_contact_id UUID,
  confirmed_category TEXT,
  user_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reconciliation_rules (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id),
  pattern TEXT NOT NULL,
  account_id UUID REFERENCES accounts(id),
  contact_id UUID,
  category TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- RLS
ALTER TABLE bank_statements ENABLE ROW LEVEL SECURITY;
ALTER TABLE bank_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE reconciliation_rules ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'bs_user' AND tablename = 'bank_statements') THEN
    CREATE POLICY bs_user ON bank_statements FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'bt_user' AND tablename = 'bank_transactions') THEN
    CREATE POLICY bt_user ON bank_transactions FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'rr_user' AND tablename = 'reconciliation_rules') THEN
    CREATE POLICY rr_user ON reconciliation_rules FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_bank_transactions_statement ON bank_transactions(statement_id);
CREATE INDEX IF NOT EXISTS idx_bank_transactions_status ON bank_transactions(match_status);
CREATE INDEX IF NOT EXISTS idx_bank_statements_user ON bank_statements(user_id);
