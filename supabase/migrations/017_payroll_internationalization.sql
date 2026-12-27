-- 017: Payroll & Tax Compliance Internationalization
-- Adds country_code to user_profiles and JSONB deductions to payroll_items

-- 1. Add country_code to user_profiles (default MY for existing users)
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS country_code TEXT DEFAULT 'MY';

-- 2. Add JSONB deductions column to payroll_items for dynamic statutory fields
ALTER TABLE public.payroll_items
  ADD COLUMN IF NOT EXISTS deductions JSONB DEFAULT '{}';

ALTER TABLE public.payroll_items
  ADD COLUMN IF NOT EXISTS employer_deductions JSONB DEFAULT '{}';

ALTER TABLE public.payroll_items
  ADD COLUMN IF NOT EXISTS country_code TEXT DEFAULT 'MY';

-- 3. Migrate existing MY data into JSONB for backward compatibility
UPDATE public.payroll_items
SET deductions = jsonb_build_object(
  'epf_employee', COALESCE(epf_employee, 0),
  'socso_employee', COALESCE(socso_employee, 0),
  'eis_employee', COALESCE(eis_employee, 0),
  'pcb_tax', COALESCE(pcb_tax, 0),
  'other_deductions', COALESCE(other_deductions, 0)
),
employer_deductions = jsonb_build_object(
  'epf_employer', COALESCE(epf_employer, 0),
  'socso_employer', COALESCE(socso_employer, 0),
  'eis_employer', COALESCE(eis_employer, 0)
),
country_code = 'MY'
WHERE deductions = '{}' OR deductions IS NULL;

-- 4. Index for country-based queries
CREATE INDEX IF NOT EXISTS idx_user_profiles_country ON public.user_profiles(country_code);
CREATE INDEX IF NOT EXISTS idx_payroll_items_country ON public.payroll_items(country_code);
