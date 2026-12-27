-- Add missing FKs on recurring_expenses for supplier_id and project_id
-- (table was created in 026 but without FK references)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recurring_expenses_supplier_id_fkey') THEN
    ALTER TABLE recurring_expenses
      ADD CONSTRAINT recurring_expenses_supplier_id_fkey
      FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recurring_expenses_project_id_fkey') THEN
    ALTER TABLE recurring_expenses
      ADD CONSTRAINT recurring_expenses_project_id_fkey
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL;
  END IF;
END $$;
