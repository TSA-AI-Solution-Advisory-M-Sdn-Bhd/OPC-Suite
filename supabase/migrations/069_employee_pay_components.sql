-- ─────────────────────────────────────────────────────────────────────────
-- Migration 069 · Employee pay components (allowances & incentives)
-- ─────────────────────────────────────────────────────────────────────────
-- Until now an employee's pay was a single `basic_salary`, and
-- `payroll_items.allowances` was one opaque number that only expense-claim
-- reimbursements ever wrote to. There was no way to say "Ali gets a RM300
-- travel allowance every month" or "pay Siti a RM1,000 Q3 incentive", and no
-- way to see what an allowance figure was actually made of on a payslip.
--
-- `employee_pay_components` holds the standing definitions, managed from HRM.
-- Each payroll run reads the components that are in force for its period and
-- folds them into `payroll_items.allowances`, recording what it used in the
-- new `allowance_breakdown` column so the payslip can itemise it.
--
-- Recurring vs one-off:
--   recurring = true  → applies to every run whose period overlaps
--                       [effective_from, effective_to]
--   recurring = false → a single payment; `consumed_by_item_id` is stamped the
--                       first time a run picks it up, so it is never paid
--                       twice. That mirrors how claims.payroll_item_id already
--                       guards against double-payment.
-- ─────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.employee_pay_components (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  employee_id         UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  kind                TEXT NOT NULL DEFAULT 'allowance'
                      CHECK (kind IN ('allowance', 'incentive')),
  label               TEXT NOT NULL,
  amount              NUMERIC(12,2) NOT NULL DEFAULT 0,
  recurring           BOOLEAN NOT NULL DEFAULT true,
  effective_from      DATE,
  effective_to        DATE,
  is_active           BOOLEAN NOT NULL DEFAULT true,
  notes               TEXT,
  -- Set when a one-off component has been folded into a payroll run.
  consumed_by_item_id UUID REFERENCES public.payroll_items(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT employee_pay_components_amount_non_negative CHECK (amount >= 0),
  CONSTRAINT employee_pay_components_date_order
    CHECK (effective_to IS NULL OR effective_from IS NULL OR effective_to >= effective_from)
);

ALTER TABLE public.employee_pay_components ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own pay components" ON public.employee_pay_components;
CREATE POLICY "Users manage own pay components" ON public.employee_pay_components
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_pay_components_employee
  ON public.employee_pay_components(user_id, employee_id);

-- Backs the per-employee lookup the payroll run does: only components that are
-- still active and not already consumed are candidates.
CREATE INDEX IF NOT EXISTS idx_pay_components_pending
  ON public.employee_pay_components(user_id, employee_id)
  WHERE is_active = true AND consumed_by_item_id IS NULL;

DROP TRIGGER IF EXISTS trg_pay_components_updated_at ON public.employee_pay_components;
CREATE TRIGGER trg_pay_components_updated_at
  BEFORE UPDATE ON public.employee_pay_components
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

GRANT ALL ON public.employee_pay_components TO authenticated;
GRANT ALL ON public.employee_pay_components TO service_role;

COMMENT ON TABLE public.employee_pay_components IS
  'Standing allowances and incentives per employee. Payroll runs fold the components in force for their period into payroll_items.allowances.';
COMMENT ON COLUMN public.employee_pay_components.recurring IS
  'true = applies to every run overlapping its effective window; false = one-off, guarded by consumed_by_item_id.';
COMMENT ON COLUMN public.employee_pay_components.consumed_by_item_id IS
  'Set once a one-off component has been folded into a payroll item. NULL until then. Prevents double-payment.';

-- ── payroll_items: itemised allowance breakdown ──────────────
ALTER TABLE public.payroll_items
  ADD COLUMN IF NOT EXISTS allowance_breakdown JSONB NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.payroll_items.allowance_breakdown IS
  'What the allowances total is made of: [{ source: "component"|"claim"|"manual", label, amount, ref_id }]. Purely descriptive — allowances remains the authoritative total.';
