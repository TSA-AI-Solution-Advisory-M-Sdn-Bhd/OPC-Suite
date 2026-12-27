-- ============================================================
-- Migration 057: Add office_phone to contacts
-- ============================================================
-- Users want to store an office (landline) number separately from the
-- existing mobile/personal `phone` column.

ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS office_phone TEXT;
