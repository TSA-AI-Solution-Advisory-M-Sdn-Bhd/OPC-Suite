-- 064_claim_reimbursement_method.sql
--
-- Splits expense-claim payouts into two channels:
--
--   1. `direct`  — settlement immediately writes a `payment_records`
--                  outbound row (legacy behaviour, e.g. employee
--                  reimbursement paid out-of-band by the boss).
--   2. `payroll` — settlement only flags the claim as paid; the next
--                  payroll run picks it up, adds the amount to that
--                  employee's `payroll_items.allowances`, and stamps
--                  `claims.payroll_item_id` so we never include the
--                  same claim twice.
--
-- The default is `'payroll'` because the primary user is a one-person
-- operator who runs payroll once a month and wants every reimbursement
-- to ride along with the salary in one cash outflow. Existing rows
-- inherit this default but `employee_id IS NULL` for all of them
-- (the create form never asked for one until this change), so the
-- payroll auto-link cannot accidentally pull them in.
--
-- The `payroll_item_id` FK does double duty:
--   - audit trail: which payroll run paid this claim out
--   - optimistic lock: payroll-run code updates with
--     `WHERE payroll_item_id IS NULL` to claim a row exactly once
--     under concurrent runs.

ALTER TABLE public.claims
  ADD COLUMN IF NOT EXISTS reimbursement_method TEXT NOT NULL DEFAULT 'payroll'
    CHECK (reimbursement_method IN ('direct', 'payroll')),
  ADD COLUMN IF NOT EXISTS payroll_item_id UUID
    REFERENCES public.payroll_items(id) ON DELETE SET NULL;

-- Partial index that backs the "find claims still owed via payroll"
-- query the run-creation endpoint hits per employee. Filtering on the
-- predicate at index level keeps the index tiny — only unpaid payroll
-- claims live here, which in steady state is a few rows per user.
CREATE INDEX IF NOT EXISTS idx_claims_pending_payroll
  ON public.claims (user_id, employee_id)
  WHERE reimbursement_method = 'payroll'
    AND payroll_item_id IS NULL
    AND status NOT IN ('cancelled', 'rejected');

COMMENT ON COLUMN public.claims.reimbursement_method IS
  'How this claim is paid out: ''direct'' = immediate payment_records ''payroll'' = bundled into next payroll run';
COMMENT ON COLUMN public.claims.payroll_item_id IS
  'Set once the claim has been folded into a payroll_items.allowances. NULL until then. Acts as both audit pointer and uniqueness guard against double-payment.';
