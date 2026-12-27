-- 018: Company Letterhead / Branding fields
-- Allows each user to customise their own company identity on all documents

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS company_name TEXT,
  ADD COLUMN IF NOT EXISTS company_logo_url TEXT,
  ADD COLUMN IF NOT EXISTS company_address TEXT,
  ADD COLUMN IF NOT EXISTS company_phone TEXT,
  ADD COLUMN IF NOT EXISTS company_email TEXT,
  ADD COLUMN IF NOT EXISTS company_registration TEXT,
  ADD COLUMN IF NOT EXISTS company_tax_id TEXT;

-- Backfill: use full_name as company_name for existing users who haven't set it
UPDATE public.user_profiles
SET company_name = full_name
WHERE company_name IS NULL AND full_name IS NOT NULL;

-- Storage bucket for company logos/assets
INSERT INTO storage.buckets (id, name, public)
VALUES ('company-assets', 'company-assets', false)
ON CONFLICT (id) DO NOTHING;

-- RLS policies for company-assets bucket
CREATE POLICY "Users can view own company assets"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'company-assets' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users can upload own company assets"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'company-assets' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users can update own company assets"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'company-assets' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users can delete own company assets"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'company-assets' AND (storage.foldername(name))[1] = auth.uid()::text);
