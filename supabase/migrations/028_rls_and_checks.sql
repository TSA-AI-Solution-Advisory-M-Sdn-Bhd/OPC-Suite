-- ====================================================
-- 028: RLS gap fixes & CHECK constraints
-- ====================================================

-- 1. support_ticket_messages: add UPDATE/DELETE policies
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'support_ticket_messages' AND policyname = 'Users can update own messages') THEN
    CREATE POLICY "Users can update own messages" ON support_ticket_messages FOR UPDATE USING (auth.uid() = sender_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'support_ticket_messages' AND policyname = 'Users can delete own messages') THEN
    CREATE POLICY "Users can delete own messages" ON support_ticket_messages FOR DELETE USING (auth.uid() = sender_id);
  END IF;
END $$;

-- 2. service_jobs CHECK constraints
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'service_jobs_status_check') THEN
    ALTER TABLE service_jobs ADD CONSTRAINT service_jobs_status_check
      CHECK (status IN ('draft', 'pending', 'scheduled', 'in_progress', 'completed', 'cancelled'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'service_jobs_priority_check') THEN
    ALTER TABLE service_jobs ADD CONSTRAINT service_jobs_priority_check
      CHECK (priority IN ('low', 'medium', 'normal', 'high', 'urgent'));
  END IF;
END $$;
