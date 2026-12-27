-- ====================================================
-- 027: Cross-module linking — project_id & service_job_id
--
-- Design: dual-dimension tracking so users with only
-- Service Planning (no Projects) can still link costs
-- to service jobs, while users with both modules get
-- full project ↔ service job ↔ cost traceability.
-- ====================================================

-- 1. service_jobs ← add project_id (optional)
ALTER TABLE service_jobs
  ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES projects(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_service_jobs_project ON service_jobs(project_id);

-- 2. quotations ← add project_id + service_job_id
ALTER TABLE quotations
  ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES projects(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS service_job_id uuid REFERENCES service_jobs(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_quotations_project ON quotations(project_id);
CREATE INDEX IF NOT EXISTS idx_quotations_sj ON quotations(service_job_id);

-- 3. tax_invoices ← add project_id + service_job_id
ALTER TABLE tax_invoices
  ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES projects(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS service_job_id uuid REFERENCES service_jobs(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_tax_invoices_project ON tax_invoices(project_id);
CREATE INDEX IF NOT EXISTS idx_tax_invoices_sj ON tax_invoices(service_job_id);

-- 4. inventory_movements ← add project_id + service_job_id
ALTER TABLE inventory_movements
  ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES projects(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS service_job_id uuid REFERENCES service_jobs(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_inv_mov_project ON inventory_movements(project_id);
CREATE INDEX IF NOT EXISTS idx_inv_mov_sj ON inventory_movements(service_job_id);

-- 5. payment_records ← add service_job_id (project_id already exists from 024)
ALTER TABLE payment_records
  ADD COLUMN IF NOT EXISTS service_job_id uuid REFERENCES service_jobs(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_payments_sj ON payment_records(service_job_id);

-- 6. journal_entry_lines ← add service_job_id (project_id already exists from 024)
ALTER TABLE journal_entry_lines
  ADD COLUMN IF NOT EXISTS service_job_id uuid REFERENCES service_jobs(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_jel_sj ON journal_entry_lines(service_job_id);

-- 7. claims ← add service_job_id (project_id already exists from 024)
ALTER TABLE claims
  ADD COLUMN IF NOT EXISTS service_job_id uuid REFERENCES service_jobs(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_claims_sj ON claims(service_job_id);

-- 8. purchase_orders ← add service_job_id (project_id already exists from 024)
ALTER TABLE purchase_orders
  ADD COLUMN IF NOT EXISTS service_job_id uuid REFERENCES service_jobs(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_po_sj ON purchase_orders(service_job_id);

-- 9. Update source_type CHECK on tax_invoices to allow 'service_job'
-- (If CHECK constraint exists, drop and re-create with expanded values)
DO $$
BEGIN
  ALTER TABLE tax_invoices DROP CONSTRAINT IF EXISTS tax_invoices_source_type_check;
  ALTER TABLE tax_invoices ADD CONSTRAINT tax_invoices_source_type_check
    CHECK (source_type IN ('sales_order', 'purchase_order', 'manual', 'service_job'));
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;
