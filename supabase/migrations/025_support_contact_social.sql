-- ====================================================
-- 025: support_tickets, support_ticket_messages, contact_social_handles
-- ====================================================

-- Contact social handles
CREATE TABLE IF NOT EXISTS contact_social_handles (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id  uuid NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  platform    text NOT NULL,
  handle      text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_csh_contact ON contact_social_handles(contact_id);

ALTER TABLE contact_social_handles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own contact social handles"
  ON contact_social_handles FOR ALL
  USING (contact_id IN (SELECT id FROM contacts WHERE user_id = auth.uid()))
  WITH CHECK (contact_id IN (SELECT id FROM contacts WHERE user_id = auth.uid()));

-- Support tickets
CREATE TABLE IF NOT EXISTS support_tickets (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title           text NOT NULL,
  description     text NOT NULL DEFAULT '',
  category        text,
  priority        text NOT NULL DEFAULT 'medium',
  status          text NOT NULL DEFAULT 'open',
  screenshot_url  text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_st_user ON support_tickets(user_id);

ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own tickets"
  ON support_tickets FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Support ticket messages
CREATE TABLE IF NOT EXISTS support_ticket_messages (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id   uuid NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  sender_id   uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message     text NOT NULL,
  is_admin    boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stm_ticket ON support_ticket_messages(ticket_id);

ALTER TABLE support_ticket_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own ticket messages"
  ON support_ticket_messages FOR SELECT
  USING (ticket_id IN (SELECT id FROM support_tickets WHERE user_id = auth.uid()));

CREATE POLICY "Users insert own ticket messages"
  ON support_ticket_messages FOR INSERT
  WITH CHECK (sender_id = auth.uid());
