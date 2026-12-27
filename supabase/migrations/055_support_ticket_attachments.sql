-- =============================================================================
-- 055 — Support ticket attachments
--
-- Purpose:
--   Replace the single `support_tickets.screenshot_url` column with a proper
--   attachments table so a user can attach multiple files (images, PDFs,
--   logs, etc.) to either the initial ticket OR any reply message.
--
--   * Backward compatible: the existing `screenshot_url` column is preserved
--     and continues to work; new tickets just write to the attachments table
--     instead.
--   * Admins inherit access via existing `is_admin` policies.
--   * RLS ensures users only see attachments on their own tickets.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.support_ticket_attachments (
  id           UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id    UUID         NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  message_id   UUID         NULL     REFERENCES public.support_ticket_messages(id) ON DELETE CASCADE,
  uploaded_by  UUID         NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  file_url     TEXT         NOT NULL,
  file_path    TEXT         NOT NULL,
  file_name    TEXT         NOT NULL,
  file_size    BIGINT       NOT NULL DEFAULT 0,
  mime_type    TEXT         NULL,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sta_ticket_id  ON public.support_ticket_attachments(ticket_id);
CREATE INDEX IF NOT EXISTS idx_sta_message_id ON public.support_ticket_attachments(message_id);

-- Size sanity check: <= 10 MB per file (matches client-side limit)
ALTER TABLE public.support_ticket_attachments
  DROP CONSTRAINT IF EXISTS support_ticket_attachments_size_chk;
ALTER TABLE public.support_ticket_attachments
  ADD  CONSTRAINT support_ticket_attachments_size_chk
  CHECK (file_size >= 0 AND file_size <= 10 * 1024 * 1024);

-- RLS
ALTER TABLE public.support_ticket_attachments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own ticket attachments"   ON public.support_ticket_attachments;
DROP POLICY IF EXISTS "Users insert own ticket attachments" ON public.support_ticket_attachments;
DROP POLICY IF EXISTS "Users delete own ticket attachments" ON public.support_ticket_attachments;
DROP POLICY IF EXISTS "Admins read all ticket attachments"  ON public.support_ticket_attachments;
DROP POLICY IF EXISTS "Admins insert all ticket attachments" ON public.support_ticket_attachments;
DROP POLICY IF EXISTS "Admins delete all ticket attachments" ON public.support_ticket_attachments;

CREATE POLICY "Users read own ticket attachments"
  ON public.support_ticket_attachments FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.support_tickets t
      WHERE t.id = ticket_id AND t.user_id = auth.uid()
    )
  );

CREATE POLICY "Users insert own ticket attachments"
  ON public.support_ticket_attachments FOR INSERT
  WITH CHECK (
    auth.uid() = uploaded_by
    AND EXISTS (
      SELECT 1 FROM public.support_tickets t
      WHERE t.id = ticket_id AND t.user_id = auth.uid()
    )
  );

CREATE POLICY "Users delete own ticket attachments"
  ON public.support_ticket_attachments FOR DELETE
  USING (auth.uid() = uploaded_by);

CREATE POLICY "Admins read all ticket attachments"
  ON public.support_ticket_attachments FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_admin
  ));

CREATE POLICY "Admins insert all ticket attachments"
  ON public.support_ticket_attachments FOR INSERT
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_admin
  ));

CREATE POLICY "Admins delete all ticket attachments"
  ON public.support_ticket_attachments FOR DELETE
  USING (EXISTS (
    SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_admin
  ));

-- =============================================================================
-- Storage bucket: support
-- =============================================================================
-- The existing UI uses `supabase.storage.from("support")`; make sure the bucket
-- exists and is private (signed URLs only) so attachments aren't world-readable.

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('support', 'support', FALSE, 10 * 1024 * 1024)
ON CONFLICT (id) DO UPDATE
  SET public = FALSE,
      file_size_limit = 10 * 1024 * 1024;

-- Bucket-level RLS: users can only read/write under support/{their-uid}/...,
-- admins have full access.
DROP POLICY IF EXISTS "Users upload own support files"  ON storage.objects;
DROP POLICY IF EXISTS "Users read own support files"    ON storage.objects;
DROP POLICY IF EXISTS "Users delete own support files"  ON storage.objects;
DROP POLICY IF EXISTS "Admins read all support files"   ON storage.objects;
DROP POLICY IF EXISTS "Admins write all support files"  ON storage.objects;

CREATE POLICY "Users upload own support files"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'support'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Users read own support files"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'support'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Users delete own support files"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'support'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Admins read all support files"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'support'
    AND EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_admin)
  );

CREATE POLICY "Admins write all support files"
  ON storage.objects FOR ALL
  USING (
    bucket_id = 'support'
    AND EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_admin)
  )
  WITH CHECK (
    bucket_id = 'support'
    AND EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_admin)
  );
