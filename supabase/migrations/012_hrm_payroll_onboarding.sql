-- ============================================================
-- Migration 012: HRM, Payroll Tables + Onboarding
-- ============================================================

-- ── 1. Onboarding columns on user_profiles ─────────────────
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS industry TEXT;

-- ── 2. Departments ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.departments (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  head_employee_id UUID,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own departments" ON public.departments
  FOR ALL USING (auth.uid() = user_id);

-- ── 3. Employees ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.employees (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  employee_id      TEXT NOT NULL,
  name             TEXT NOT NULL,
  email            TEXT,
  phone            TEXT,
  department_id    UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  department       TEXT,
  position         TEXT,
  employment_type  TEXT NOT NULL DEFAULT 'full_time'
                   CHECK (employment_type IN ('full_time','part_time','contract')),
  join_date        DATE,
  status           TEXT NOT NULL DEFAULT 'active'
                   CHECK (status IN ('active','inactive','terminated')),
  basic_salary     NUMERIC NOT NULL DEFAULT 0,
  bank_name        TEXT,
  bank_account     TEXT,
  ic_number        TEXT,
  tax_id           TEXT,
  emergency_contact TEXT,
  emergency_phone  TEXT,
  avatar_url       TEXT,
  notes            TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, employee_id)
);
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own employees" ON public.employees
  FOR ALL USING (auth.uid() = user_id);

-- FK from departments back to employees (head)
-- PostgreSQL has no ADD CONSTRAINT IF NOT EXISTS.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_dept_head') THEN
    ALTER TABLE public.departments
      ADD CONSTRAINT fk_dept_head
      FOREIGN KEY (head_employee_id) REFERENCES public.employees(id) ON DELETE SET NULL;
  END IF;
END $$;

-- ── 4. Attendance Records ───────────────────────────────────
CREATE TABLE IF NOT EXISTS public.attendance_records (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  date        DATE NOT NULL,
  clock_in    TIME,
  clock_out   TIME,
  status      TEXT NOT NULL DEFAULT 'present'
              CHECK (status IN ('present','absent','late','half_day','leave')),
  notes       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(employee_id, date)
);
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own attendance" ON public.attendance_records
  FOR ALL USING (auth.uid() = user_id);

-- ── 5. Leave Requests ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.leave_requests (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  employee_id  UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  leave_type   TEXT NOT NULL DEFAULT 'annual'
               CHECK (leave_type IN ('annual','sick','unpaid','maternity','paternity','emergency')),
  start_date   DATE NOT NULL,
  end_date     DATE NOT NULL,
  days         NUMERIC NOT NULL DEFAULT 1,
  status       TEXT NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending','approved','rejected')),
  approved_by  TEXT,
  reason       TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.leave_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own leave requests" ON public.leave_requests
  FOR ALL USING (auth.uid() = user_id);

-- ── 6. Leave Balances ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.leave_balances (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  employee_id      UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  year             INT NOT NULL,
  annual_entitled  NUMERIC NOT NULL DEFAULT 14,
  annual_used      NUMERIC NOT NULL DEFAULT 0,
  sick_entitled    NUMERIC NOT NULL DEFAULT 14,
  sick_used        NUMERIC NOT NULL DEFAULT 0,
  unpaid_used      NUMERIC NOT NULL DEFAULT 0,
  other_used       NUMERIC NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(employee_id, year)
);
ALTER TABLE public.leave_balances ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own leave balances" ON public.leave_balances
  FOR ALL USING (auth.uid() = user_id);

-- ── 7. Payroll Runs ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.payroll_runs (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  period_start      DATE NOT NULL,
  period_end        DATE NOT NULL,
  status            TEXT NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft','processing','completed','cancelled')),
  total_gross       NUMERIC NOT NULL DEFAULT 0,
  total_deductions  NUMERIC NOT NULL DEFAULT 0,
  total_net         NUMERIC NOT NULL DEFAULT 0,
  run_date          DATE,
  notes             TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.payroll_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own payroll runs" ON public.payroll_runs
  FOR ALL USING (auth.uid() = user_id);

-- ── 8. Payroll Items ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.payroll_items (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payroll_run_id      UUID NOT NULL REFERENCES public.payroll_runs(id) ON DELETE CASCADE,
  employee_id         UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  basic_salary        NUMERIC NOT NULL DEFAULT 0,
  overtime            NUMERIC NOT NULL DEFAULT 0,
  allowances          NUMERIC NOT NULL DEFAULT 0,
  gross               NUMERIC NOT NULL DEFAULT 0,
  epf_employee        NUMERIC NOT NULL DEFAULT 0,
  epf_employer        NUMERIC NOT NULL DEFAULT 0,
  socso_employee      NUMERIC NOT NULL DEFAULT 0,
  socso_employer      NUMERIC NOT NULL DEFAULT 0,
  eis_employee        NUMERIC NOT NULL DEFAULT 0,
  eis_employer        NUMERIC NOT NULL DEFAULT 0,
  pcb_tax             NUMERIC NOT NULL DEFAULT 0,
  other_deductions    NUMERIC NOT NULL DEFAULT 0,
  net_pay             NUMERIC NOT NULL DEFAULT 0,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(payroll_run_id, employee_id)
);
ALTER TABLE public.payroll_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own payroll items" ON public.payroll_items
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.payroll_runs pr
      WHERE pr.id = payroll_run_id AND pr.user_id = auth.uid()
    )
  );

-- ── 9. Grant permissions ────────────────────────────────────
GRANT SELECT, INSERT, UPDATE, DELETE ON public.departments       TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.employees          TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.attendance_records TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.leave_requests     TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.leave_balances     TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payroll_runs       TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payroll_items      TO authenticated;
