-- ============================================================
-- Migration 065: HRM — OPC self-employee + intern types
-- ============================================================
-- Why: the EmployeeDetailView edit form already exposes "Intern" as an
--      option, but the table-level CHECK constraint from migration 012 only
--      permits ('full_time','part_time','contract'). Saving an intern would
--      have failed silently for the user.
--
-- We also introduce a new "self" type. In an OPC (one-person company)
-- context the owner usually pays themselves a director's fee or salary
-- (e.g. EPF/SOCSO contributions in Malaysia) and needs a real employee
-- record to drive payroll. The "self" type lets us flag that record so the
-- UI can show a "Self (Owner)" badge and protect it from accidental
-- deletion.

ALTER TABLE public.employees
  DROP CONSTRAINT IF EXISTS employees_employment_type_check;

ALTER TABLE public.employees
  ADD CONSTRAINT employees_employment_type_check
  CHECK (employment_type IN ('full_time','part_time','contract','intern','self'));

COMMENT ON COLUMN public.employees.employment_type IS
  'full_time | part_time | contract | intern | self. "self" marks the OPC owner''s own employee record (usually one per user_id).';
