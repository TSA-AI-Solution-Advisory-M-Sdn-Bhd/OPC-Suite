-- ====================================================
-- 045: Admin workflow columns, constraints, and policies for support_tickets
-- ====================================================

-- New columns (all nullable, additive — safe to re-run)
ALTER TABLE support_tickets
  ADD COLUMN IF NOT EXISTS assigned_to   uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE support_tickets
  ADD COLUMN IF NOT EXISTS internal_note text;

ALTER TABLE support_tickets
  ADD COLUMN IF NOT EXISTS resolved_at   timestamptz;

ALTER TABLE support_tickets
  ADD COLUMN IF NOT EXISTS closed_at     timestamptz;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_st_assigned_to ON support_tickets(assigned_to);
CREATE INDEX IF NOT EXISTS idx_st_status      ON support_tickets(status);

-- Status CHECK constraint (idempotent: drop-if-exists then add)
ALTER TABLE support_tickets DROP CONSTRAINT IF EXISTS support_tickets_status_check;
ALTER TABLE support_tickets
  ADD CONSTRAINT support_tickets_status_check
  CHECK (status IN ('open','in_progress','resolved','closed'));

-- Priority CHECK constraint (idempotent)
ALTER TABLE support_tickets DROP CONSTRAINT IF EXISTS support_tickets_priority_check;
ALTER TABLE support_tickets
  ADD CONSTRAINT support_tickets_priority_check
  CHECK (priority IN ('low','medium','high','urgent'));

-- Admin RLS policies — preserve existing "Users manage own tickets" policy
DROP POLICY IF EXISTS "Admins read all tickets"   ON support_tickets;
DROP POLICY IF EXISTS "Admins update all tickets" ON support_tickets;
DROP POLICY IF EXISTS "Admins delete all tickets" ON support_tickets;

CREATE POLICY "Admins read all tickets"
  ON support_tickets FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM user_profiles WHERE id = auth.uid() AND is_admin
  ));

CREATE POLICY "Admins update all tickets"
  ON support_tickets FOR UPDATE
  USING (EXISTS (
    SELECT 1 FROM user_profiles WHERE id = auth.uid() AND is_admin
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM user_profiles WHERE id = auth.uid() AND is_admin
  ));

CREATE POLICY "Admins delete all tickets"
  ON support_tickets FOR DELETE
  USING (EXISTS (
    SELECT 1 FROM user_profiles WHERE id = auth.uid() AND is_admin
  ));

-- Admin RLS policies for ticket messages
DROP POLICY IF EXISTS "Admins read all ticket messages"   ON support_ticket_messages;
DROP POLICY IF EXISTS "Admins update all ticket messages" ON support_ticket_messages;
DROP POLICY IF EXISTS "Admins delete all ticket messages" ON support_ticket_messages;

CREATE POLICY "Admins read all ticket messages"
  ON support_ticket_messages FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM user_profiles WHERE id = auth.uid() AND is_admin
  ));

CREATE POLICY "Admins update all ticket messages"
  ON support_ticket_messages FOR UPDATE
  USING (EXISTS (
    SELECT 1 FROM user_profiles WHERE id = auth.uid() AND is_admin
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM user_profiles WHERE id = auth.uid() AND is_admin
  ));

CREATE POLICY "Admins delete all ticket messages"
  ON support_ticket_messages FOR DELETE
  USING (EXISTS (
    SELECT 1 FROM user_profiles WHERE id = auth.uid() AND is_admin
  ));
