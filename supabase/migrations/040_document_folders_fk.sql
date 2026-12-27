-- 040: Fix document_folders FK to reference auth.users instead of profiles
-- Migration 031_document_folders.sql created an FK to public.profiles, but the
-- application uses public.user_profiles linked to auth.users. This fixes the FK.

ALTER TABLE public.document_folders
  DROP CONSTRAINT IF EXISTS document_folders_user_id_fkey;

-- Re-point to auth.users which is the source of truth for user identity
ALTER TABLE public.document_folders
  ADD CONSTRAINT document_folders_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
