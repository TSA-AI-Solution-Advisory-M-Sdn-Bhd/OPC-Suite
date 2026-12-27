-- Migration 007: Per-user automation feature flags
-- Adds automation_settings jsonb column to user_profiles so each user
-- can independently enable/disable automation chains.

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS automation_settings jsonb DEFAULT '{
    "inventory_enabled": true,
    "accounting_enabled": true,
    "tax_enabled": true,
    "auto_send_enabled": true
  }'::jsonb;

COMMENT ON COLUMN public.user_profiles.automation_settings IS
  'Per-user automation toggles: inventory_enabled, accounting_enabled, tax_enabled, auto_send_enabled';
