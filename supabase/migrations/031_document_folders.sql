-- ============================================================
-- Migration 031: Document Folders module
-- Adds document_folders table and folder_id FK to documents.
-- These existed in the live database but were missing from
-- the migration history.
-- ============================================================

-- 1. Create document_folders table
CREATE TABLE IF NOT EXISTS public.document_folders (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  parent_id   UUID REFERENCES public.document_folders(id) ON DELETE SET NULL,
  color       TEXT NOT NULL DEFAULT '#6366f1',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ,
  UNIQUE(user_id, name, parent_id)
);

ALTER TABLE public.document_folders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own document_folders"
  ON public.document_folders FOR ALL
  USING (auth.uid() = user_id);

CREATE INDEX idx_document_folders_user   ON public.document_folders(user_id);
CREATE INDEX idx_document_folders_parent ON public.document_folders(parent_id);

-- 2. Add folder_id to documents (if not already present)
ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS folder_id UUID
    REFERENCES public.document_folders(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_documents_folder ON public.documents(folder_id);

-- 3. Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON public.document_folders TO authenticated;
