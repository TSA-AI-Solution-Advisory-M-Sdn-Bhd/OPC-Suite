-- ============================================================
-- Migration 014: POS Retail, Claims
-- ============================================================

-- ── 1. Extend user_integrations provider check ───────────────
ALTER TABLE public.user_integrations
  DROP CONSTRAINT IF EXISTS user_integrations_provider_check;

ALTER TABLE public.user_integrations
  ADD CONSTRAINT user_integrations_provider_check
  CHECK (provider IN ('twilio', 'whatsapp', 'daily', 'smtp', 'tracking_api', 'pos_payment'));

-- ── 2. Extend sales_orders for POS ─────────────────────────────
ALTER TABLE public.sales_orders
  ADD COLUMN IF NOT EXISTS order_source    TEXT NOT NULL DEFAULT 'manual'
    CHECK (order_source IN ('manual','pos_retail','online')),
  ADD COLUMN IF NOT EXISTS pos_session_id  UUID;

-- ── 3. POS Terminals ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.pos_terminals (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name          TEXT        NOT NULL,
  terminal_type TEXT        NOT NULL DEFAULT 'retail'
                            CHECK (terminal_type IN ('retail')),
  location      TEXT,
  is_active     BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.pos_terminals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own pos_terminals"
  ON public.pos_terminals FOR ALL
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_pos_terminals_user ON public.pos_terminals(user_id);

-- ── 4. POS Sessions (shift/cash drawer) ─────────────────────
CREATE TABLE IF NOT EXISTS public.pos_sessions (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  terminal_id     UUID        REFERENCES public.pos_terminals(id) ON DELETE SET NULL,
  session_number  TEXT        NOT NULL,
  status          TEXT        NOT NULL DEFAULT 'open'
                              CHECK (status IN ('open','closed')),
  opened_by       TEXT,
  opened_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at       TIMESTAMPTZ,
  opening_float   NUMERIC     NOT NULL DEFAULT 0,
  closing_float   NUMERIC,
  total_sales     NUMERIC     NOT NULL DEFAULT 0,
  total_refunds   NUMERIC     NOT NULL DEFAULT 0,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.pos_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own pos_sessions"
  ON public.pos_sessions FOR ALL
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_pos_sessions_user   ON public.pos_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_pos_sessions_status ON public.pos_sessions(user_id, status);

-- Add FK from sales_orders to pos_sessions
-- PostgreSQL has no ADD CONSTRAINT IF NOT EXISTS.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_so_pos_session') THEN
    ALTER TABLE public.sales_orders
      ADD CONSTRAINT fk_so_pos_session
      FOREIGN KEY (pos_session_id) REFERENCES public.pos_sessions(id) ON DELETE SET NULL;
  END IF;
END $$;

-- ── 5. POS Order Payments (split-pay, multi-method) ──────────
CREATE TABLE IF NOT EXISTS public.pos_order_payments (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sales_order_id  UUID        NOT NULL REFERENCES public.sales_orders(id) ON DELETE CASCADE,
  payment_method  TEXT        NOT NULL DEFAULT 'cash'
                              CHECK (payment_method IN ('cash','card','ewallet','voucher','credit','other')),
  amount          NUMERIC     NOT NULL DEFAULT 0,
  reference       TEXT,
  change_given    NUMERIC     NOT NULL DEFAULT 0,
  processed_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.pos_order_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own pos_order_payments"
  ON public.pos_order_payments FOR ALL
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_pos_order_payments_order ON public.pos_order_payments(sales_order_id);

-- ── 6. Claims ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.claims (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  claim_number      TEXT        NOT NULL,
  claim_type        TEXT        NOT NULL DEFAULT 'customer'
                    CHECK (claim_type IN ('customer','supplier','employee')),
  status            TEXT        NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft','submitted','under_review','approved','rejected','settled','cancelled')),
  -- Reference to source document
  reference_type    TEXT
                    CHECK (reference_type IN ('sales_order','purchase_order','employee','manual')),
  reference_id      UUID,
  -- Party details
  contact_id        UUID        REFERENCES public.contacts(id) ON DELETE SET NULL,
  supplier_id       UUID        REFERENCES public.suppliers(id) ON DELETE SET NULL,
  employee_id       UUID        REFERENCES public.employees(id) ON DELETE SET NULL,
  claimant_name     TEXT,
  claimant_email    TEXT,
  -- Claim details
  title             TEXT        NOT NULL,
  description       TEXT,
  claim_reason      TEXT        NOT NULL DEFAULT 'other'
                    CHECK (claim_reason IN (
                      'defective','wrong_item','missing_item','short_delivery',
                      'quality_issue','warranty','damage','overpayment',
                      'expense_reimbursement','other'
                    )),
  -- Financials
  amount_claimed    NUMERIC     NOT NULL DEFAULT 0,
  amount_approved   NUMERIC,
  currency          TEXT        NOT NULL DEFAULT 'USD',
  -- Workflow timestamps / actors
  submitted_by      TEXT,
  reviewed_by       TEXT,
  approved_by       TEXT,
  settled_by        TEXT,
  submitted_at      TIMESTAMPTZ,
  reviewed_at       TIMESTAMPTZ,
  approved_at       TIMESTAMPTZ,
  settled_at        TIMESTAMPTZ,
  internal_notes    TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, claim_number)
);

ALTER TABLE public.claims ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own claims"
  ON public.claims FOR ALL
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_claims_user_id   ON public.claims(user_id);
CREATE INDEX IF NOT EXISTS idx_claims_type      ON public.claims(user_id, claim_type);
CREATE INDEX IF NOT EXISTS idx_claims_status    ON public.claims(user_id, status);
CREATE INDEX IF NOT EXISTS idx_claims_reference ON public.claims(reference_type, reference_id);

-- ── 10. Claim Lines ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.claim_lines (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id    UUID        NOT NULL REFERENCES public.claims(id) ON DELETE CASCADE,
  user_id     UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id  UUID        REFERENCES public.products(id) ON DELETE SET NULL,
  item_id     UUID        REFERENCES public.inventory_items(id) ON DELETE SET NULL,
  description TEXT        NOT NULL,
  qty         NUMERIC     NOT NULL DEFAULT 1,
  unit_price  NUMERIC     NOT NULL DEFAULT 0,
  amount      NUMERIC     GENERATED ALWAYS AS (qty * unit_price) STORED,
  notes       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.claim_lines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own claim_lines"
  ON public.claim_lines FOR ALL
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_claim_lines_claim ON public.claim_lines(claim_id);

-- ── 11. Claim Events (audit trail) ───────────────────────────
CREATE TABLE IF NOT EXISTS public.claim_events (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id    UUID        NOT NULL REFERENCES public.claims(id) ON DELETE CASCADE,
  user_id     UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type  TEXT        NOT NULL,
  from_status TEXT,
  to_status   TEXT,
  notes       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.claim_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own claim_events"
  ON public.claim_events FOR ALL
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_claim_events_claim ON public.claim_events(claim_id);

-- ── 12. Claim Attachments ────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.claim_attachments (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id    UUID        NOT NULL REFERENCES public.claims(id) ON DELETE CASCADE,
  user_id     UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  file_name   TEXT        NOT NULL,
  file_url    TEXT        NOT NULL,
  file_type   TEXT,
  size_bytes  BIGINT      DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.claim_attachments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own claim_attachments"
  ON public.claim_attachments FOR ALL
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_claim_attachments_claim ON public.claim_attachments(claim_id);

-- ── 13. Claim Settlements ────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.claim_settlements (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id          UUID        NOT NULL REFERENCES public.claims(id) ON DELETE CASCADE,
  user_id           UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  settlement_type   TEXT        NOT NULL DEFAULT 'refund'
                    CHECK (settlement_type IN (
                      'refund','credit_note','return_to_stock','reimbursement','replacement','write_off'
                    )),
  amount            NUMERIC     NOT NULL DEFAULT 0,
  currency          TEXT        NOT NULL DEFAULT 'USD',
  payment_method    TEXT,
  reference         TEXT,
  inventory_item_id UUID        REFERENCES public.inventory_items(id) ON DELETE SET NULL,
  qty_returned      NUMERIC,
  notes             TEXT,
  settled_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.claim_settlements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own claim_settlements"
  ON public.claim_settlements FOR ALL
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_claim_settlements_claim ON public.claim_settlements(claim_id);

-- ── 14. Grant permissions ────────────────────────────────────
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pos_terminals          TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pos_sessions           TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pos_order_payments     TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.claims                 TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.claim_lines            TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.claim_events           TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.claim_attachments      TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.claim_settlements      TO authenticated;

-- ── 15. updated_at triggers ──────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at_pos_claims()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_pos_terminals_updated_at
  BEFORE UPDATE ON public.pos_terminals
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_pos_claims();

CREATE TRIGGER trg_pos_sessions_updated_at
  BEFORE UPDATE ON public.pos_sessions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_pos_claims();

CREATE TRIGGER trg_claims_updated_at
  BEFORE UPDATE ON public.claims
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_pos_claims();
