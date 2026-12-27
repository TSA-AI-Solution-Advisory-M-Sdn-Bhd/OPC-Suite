-- Migration 006: Automation Additions
-- Adds columns needed for full CRM automation rollout

-- ============================================================
-- NOTES: source column (user vs ai) + note_type
-- ============================================================
ALTER TABLE public.notes
  ADD COLUMN IF NOT EXISTS source text DEFAULT 'user' CHECK (source IN ('user', 'ai')),
  ADD COLUMN IF NOT EXISTS note_type text DEFAULT 'general'
    CHECK (note_type IN ('general', 'call_summary', 'meeting_notes', 'ai_analysis', 'ai_summary'));

-- ============================================================
-- SALES ORDERS: payment slip + automation tracking
-- ============================================================
ALTER TABLE public.sales_orders
  ADD COLUMN IF NOT EXISTS payment_slip_url text,
  ADD COLUMN IF NOT EXISTS payment_slip_path text,
  ADD COLUMN IF NOT EXISTS paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS automation_flags jsonb DEFAULT '{}';

-- ============================================================
-- PAYMENT RECORDS: slip storage
-- ============================================================
ALTER TABLE public.payment_records
  ADD COLUMN IF NOT EXISTS slip_storage_path text,
  ADD COLUMN IF NOT EXISTS slip_url text;

-- ============================================================
-- PRODUCT BROCHURES table (dedicated for brochure/catalog assets)
-- ============================================================
CREATE TABLE IF NOT EXISTS product_brochures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  product_id uuid REFERENCES products(id) ON DELETE CASCADE NOT NULL,
  name text NOT NULL,
  storage_path text NOT NULL,
  file_url text,
  file_type text DEFAULT 'application/pdf',
  size_bytes bigint DEFAULT 0,
  created_at timestamptz DEFAULT now() NOT NULL
);

ALTER TABLE product_brochures ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own product_brochures" ON product_brochures
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_product_brochures_product_id ON product_brochures(product_id);
CREATE INDEX IF NOT EXISTS idx_product_brochures_user_id ON product_brochures(user_id);

-- ============================================================
-- EMAIL THREADS & MESSAGES (for communication module)
-- ============================================================
CREATE TABLE IF NOT EXISTS email_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  contact_id uuid REFERENCES contacts(id) ON DELETE SET NULL,
  subject text NOT NULL,
  last_message_at timestamptz DEFAULT now(),
  unread_count integer DEFAULT 0,
  created_at timestamptz DEFAULT now() NOT NULL
);

ALTER TABLE email_threads ENABLE ROW LEVEL SECURITY;
-- 003 already created this policy; recreate it so the file can run after 003.
DROP POLICY IF EXISTS "Users can manage own email_threads" ON email_threads;
CREATE POLICY "Users can manage own email_threads" ON email_threads
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_email_threads_user_id ON email_threads(user_id);
CREATE INDEX IF NOT EXISTS idx_email_threads_contact_id ON email_threads(contact_id);

CREATE TABLE IF NOT EXISTS email_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid REFERENCES email_threads(id) ON DELETE CASCADE NOT NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  from_address text NOT NULL,
  to_address text NOT NULL,
  subject text,
  body text NOT NULL,
  direction text NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  sent_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now() NOT NULL
);

ALTER TABLE email_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can manage own email_messages" ON email_messages;
CREATE POLICY "Users can manage own email_messages" ON email_messages
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_email_messages_thread_id ON email_messages(thread_id);
CREATE INDEX IF NOT EXISTS idx_email_messages_user_id ON email_messages(user_id);
