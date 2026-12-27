-- AI Assistant conversation history
CREATE TABLE IF NOT EXISTS assistant_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  title text DEFAULT 'New conversation',
  messages jsonb DEFAULT '[]'::jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE assistant_conversations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own assistant conversations"
  ON assistant_conversations FOR ALL
  USING (auth.uid() = user_id);

CREATE INDEX idx_assistant_conv_user ON assistant_conversations(user_id, updated_at DESC);
