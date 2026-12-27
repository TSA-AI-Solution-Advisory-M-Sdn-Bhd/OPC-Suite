-- Migration 005: Tax Compliance Module
-- Global e-Invoice, SST/GST/VAT support
-- ============================================================

-- ============================================================
-- TAX REGISTRATIONS
-- Holds the business TIN/SST/VAT registration numbers per user per country
-- ============================================================
CREATE TABLE IF NOT EXISTS tax_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  country_code text NOT NULL,                    -- 'MY', 'SG', 'ID', 'TH', ...
  tax_type text NOT NULL,                        -- 'SST', 'GST', 'VAT', 'PPN'
  registration_number text NOT NULL,             -- TIN / GST Reg / VAT Reg
  business_name text NOT NULL,
  business_address text,
  msic_code text,                                -- MY: MSIC code for e-Invoice
  business_activity_desc text,                   -- MY: activity description
  is_active boolean DEFAULT true,
  metadata jsonb DEFAULT '{}',                   -- country-specific extra fields
  created_at timestamptz DEFAULT now() NOT NULL,
  updated_at timestamptz DEFAULT now() NOT NULL,
  UNIQUE (user_id, country_code, tax_type)
);

ALTER TABLE tax_registrations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own tax_registrations" ON tax_registrations
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_tax_registrations_user_id ON tax_registrations(user_id);
CREATE INDEX IF NOT EXISTS idx_tax_registrations_country ON tax_registrations(country_code);

-- ============================================================
-- TAX RATES
-- User-configurable tax rate table per country
-- ============================================================
CREATE TABLE IF NOT EXISTS tax_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  country_code text NOT NULL,
  tax_type text NOT NULL,
  code text NOT NULL,                            -- 'SR', 'ZR', 'ES', 'TX', ...
  name text NOT NULL,                            -- 'Standard Rate', 'Zero Rated', ...
  rate numeric(5,2) NOT NULL DEFAULT 0,
  applies_to text DEFAULT 'sales',               -- 'sales', 'purchases', 'both'
  is_active boolean DEFAULT true,
  metadata jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now() NOT NULL,
  UNIQUE (user_id, country_code, code)
);

ALTER TABLE tax_rates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own tax_rates" ON tax_rates
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_tax_rates_user_id ON tax_rates(user_id);
CREATE INDEX IF NOT EXISTS idx_tax_rates_country ON tax_rates(country_code);

-- ============================================================
-- TAX INVOICES
-- Unified e-Invoice / tax document record (country-agnostic)
-- ============================================================
CREATE TABLE IF NOT EXISTS tax_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  country_code text NOT NULL,
  tax_type text NOT NULL,
  invoice_type text NOT NULL DEFAULT 'invoice'
    CHECK (invoice_type IN ('invoice', 'credit_note', 'debit_note', 'refund_note', 'self_billed')),
  invoice_number text NOT NULL,
  reference_invoice_id uuid REFERENCES tax_invoices(id) ON DELETE SET NULL,  -- for CN/DN
  -- Source linking (sales_orders or purchase_orders)
  source_type text CHECK (source_type IN ('sales_order', 'purchase_order', 'manual')),
  source_id uuid,
  -- Parties
  seller_name text,
  seller_tin text,
  seller_registration text,
  seller_address text,
  seller_msic text,
  buyer_name text,
  buyer_tin text,
  buyer_registration text,
  buyer_email text,
  buyer_address text,
  -- Financials
  currency text DEFAULT 'MYR',
  exchange_rate numeric(10,6) DEFAULT 1,
  subtotal numeric(12,2) NOT NULL DEFAULT 0,
  total_discount numeric(12,2) DEFAULT 0,
  total_tax numeric(12,2) NOT NULL DEFAULT 0,
  total numeric(12,2) NOT NULL DEFAULT 0,
  -- Government submission tracking
  govt_status text DEFAULT 'draft'
    CHECK (govt_status IN ('draft', 'pending', 'valid', 'invalid', 'cancelled', 'rejected')),
  govt_uuid text,                                -- LHDN/govt issued UUID after submission
  govt_long_id text,                             -- LHDN longId (MY)
  govt_submission_url text,                      -- link to view on govt portal
  govt_validation_message text,
  submitted_at timestamptz,
  validated_at timestamptz,
  cancelled_at timestamptz,
  -- Dates
  invoice_date date DEFAULT CURRENT_DATE,
  due_date date,
  -- Extra
  notes text,
  metadata jsonb DEFAULT '{}',                   -- country-specific fields
  created_at timestamptz DEFAULT now() NOT NULL,
  updated_at timestamptz DEFAULT now() NOT NULL
);

ALTER TABLE tax_invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own tax_invoices" ON tax_invoices
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_tax_invoices_user_id ON tax_invoices(user_id);
CREATE INDEX IF NOT EXISTS idx_tax_invoices_country ON tax_invoices(country_code);
CREATE INDEX IF NOT EXISTS idx_tax_invoices_status ON tax_invoices(govt_status);
CREATE INDEX IF NOT EXISTS idx_tax_invoices_source ON tax_invoices(source_type, source_id);
CREATE INDEX IF NOT EXISTS idx_tax_invoices_date ON tax_invoices(invoice_date);

-- ============================================================
-- TAX INVOICE LINES
-- Line items per invoice
-- ============================================================
CREATE TABLE IF NOT EXISTS tax_invoice_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tax_invoice_id uuid REFERENCES tax_invoices(id) ON DELETE CASCADE NOT NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  line_number int NOT NULL DEFAULT 1,
  product_id uuid REFERENCES products(id) ON DELETE SET NULL,
  description text NOT NULL,
  classification text,                           -- MY: classification code (e.g. '004')
  qty numeric(12,4) NOT NULL DEFAULT 1,
  unit_price numeric(12,2) NOT NULL DEFAULT 0,
  discount_pct numeric(5,2) DEFAULT 0,
  discount_amount numeric(12,2) DEFAULT 0,
  tax_rate_code text,                            -- references tax_rates.code
  tax_rate numeric(5,2) DEFAULT 0,
  tax_amount numeric(12,2) DEFAULT 0,
  subtotal numeric(12,2) NOT NULL DEFAULT 0,
  total numeric(12,2) NOT NULL DEFAULT 0,
  metadata jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now() NOT NULL
);

ALTER TABLE tax_invoice_lines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own tax_invoice_lines" ON tax_invoice_lines
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_tax_invoice_lines_invoice_id ON tax_invoice_lines(tax_invoice_id);

-- ============================================================
-- TAX SUBMISSIONS
-- Full audit trail: request/response per submission attempt
-- ============================================================
CREATE TABLE IF NOT EXISTS tax_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  tax_invoice_id uuid REFERENCES tax_invoices(id) ON DELETE CASCADE NOT NULL,
  country_code text NOT NULL,
  action text NOT NULL CHECK (action IN ('submit', 'cancel', 'status_check', 'reject')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'success', 'failed')),
  request_payload jsonb DEFAULT '{}',
  response_payload jsonb DEFAULT '{}',
  error_message text,
  http_status int,
  created_at timestamptz DEFAULT now() NOT NULL
);

ALTER TABLE tax_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own tax_submissions" ON tax_submissions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_tax_submissions_user_id ON tax_submissions(user_id);
CREATE INDEX IF NOT EXISTS idx_tax_submissions_invoice_id ON tax_submissions(tax_invoice_id);

-- ============================================================
-- TAX RETURNS
-- Period-level filing summaries (SST bimonthly, GST quarterly, etc.)
-- ============================================================
CREATE TABLE IF NOT EXISTS tax_returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  country_code text NOT NULL,
  tax_type text NOT NULL,
  period_start date NOT NULL,
  period_end date NOT NULL,
  filing_status text DEFAULT 'open'
    CHECK (filing_status IN ('open', 'ready', 'submitted', 'accepted', 'overdue')),
  total_output_tax numeric(12,2) DEFAULT 0,   -- tax collected (sales)
  total_input_tax numeric(12,2) DEFAULT 0,    -- tax paid (purchases)
  net_tax_payable numeric(12,2) DEFAULT 0,
  invoice_count int DEFAULT 0,
  reference_number text,                       -- filing reference from authority
  due_date date,
  filed_at timestamptz,
  notes text,
  metadata jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now() NOT NULL,
  updated_at timestamptz DEFAULT now() NOT NULL,
  UNIQUE (user_id, country_code, tax_type, period_start)
);

ALTER TABLE tax_returns ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own tax_returns" ON tax_returns
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_tax_returns_user_id ON tax_returns(user_id);
CREATE INDEX IF NOT EXISTS idx_tax_returns_period ON tax_returns(country_code, period_start);

-- ============================================================
-- TRIGGERS: updated_at
-- ============================================================
CREATE TRIGGER trg_tax_registrations_updated_at
  BEFORE UPDATE ON tax_registrations FOR EACH ROW EXECUTE FUNCTION update_updated_at_erp();

CREATE TRIGGER trg_tax_invoices_updated_at
  BEFORE UPDATE ON tax_invoices FOR EACH ROW EXECUTE FUNCTION update_updated_at_erp();

CREATE TRIGGER trg_tax_returns_updated_at
  BEFORE UPDATE ON tax_returns FOR EACH ROW EXECUTE FUNCTION update_updated_at_erp();

-- ============================================================
-- SEED: Default Malaysia tax rates
-- Inserted as system seed; user_id is null placeholder — 
-- users should clone to their own tax_rates on first setup
-- ============================================================
-- (Seeded via API on first Malaysia registration setup, not here)
