-- 035: Email mailbox enhancements (folders, stars, labels, attachments)

-- email_threads additions
ALTER TABLE email_threads ADD COLUMN IF NOT EXISTS is_starred BOOLEAN DEFAULT false;
ALTER TABLE email_threads ADD COLUMN IF NOT EXISTS folder TEXT DEFAULT 'inbox'
  CHECK (folder IN ('inbox','sent','drafts','trash','archive'));

-- email_messages additions
ALTER TABLE email_messages ADD COLUMN IF NOT EXISTS is_read BOOLEAN DEFAULT false;
ALTER TABLE email_messages ADD COLUMN IF NOT EXISTS cc TEXT;
ALTER TABLE email_messages ADD COLUMN IF NOT EXISTS bcc TEXT;
ALTER TABLE email_messages ADD COLUMN IF NOT EXISTS attachments JSONB DEFAULT '[]';

-- email_labels table
CREATE TABLE IF NOT EXISTS email_labels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  color TEXT DEFAULT '#6366f1',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
ALTER TABLE email_labels ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own email_labels" ON email_labels
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- email_thread_labels junction
CREATE TABLE IF NOT EXISTS email_thread_labels (
  thread_id uuid REFERENCES email_threads(id) ON DELETE CASCADE NOT NULL,
  label_id uuid REFERENCES email_labels(id) ON DELETE CASCADE NOT NULL,
  PRIMARY KEY (thread_id, label_id)
);
ALTER TABLE email_thread_labels ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own thread_labels" ON email_thread_labels
  FOR ALL USING (
    EXISTS (SELECT 1 FROM email_threads WHERE id = thread_id AND user_id = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM email_threads WHERE id = thread_id AND user_id = auth.uid())
  );

-- indexes
CREATE INDEX IF NOT EXISTS idx_email_threads_folder ON email_threads(folder);
CREATE INDEX IF NOT EXISTS idx_email_threads_starred ON email_threads(is_starred) WHERE is_starred = true;
CREATE INDEX IF NOT EXISTS idx_email_messages_is_read ON email_messages(is_read);
