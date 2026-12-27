-- Add message_id for IMAP deduplication
ALTER TABLE email_messages ADD COLUMN IF NOT EXISTS message_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_email_messages_message_id
  ON email_messages(user_id, message_id) WHERE message_id IS NOT NULL;

-- Add last_sync_at to track sync status
ALTER TABLE user_integrations ADD COLUMN IF NOT EXISTS last_sync_at TIMESTAMPTZ;
