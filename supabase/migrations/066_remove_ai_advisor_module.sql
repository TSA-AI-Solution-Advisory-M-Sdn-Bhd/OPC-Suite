-- ─────────────────────────────────────────────────────────────────────────
-- Migration 066 · Remove the legacy "ai_advisor" module from user settings
-- ─────────────────────────────────────────────────────────────────────────
-- The bundled AI Advisor product was retired in favour of BYOK + RAG search.
-- Existing user_profiles rows still carry `module_settings.ai_advisor` and
-- onboarded business presets reference it. This migration safely strips the
-- key from every JSONB blob without touching unrelated module flags.
-- Idempotent: re-running has no effect once the key is gone.
-- ─────────────────────────────────────────────────────────────────────────

UPDATE public.user_profiles
SET module_settings = (module_settings - 'ai_advisor')
WHERE module_settings ? 'ai_advisor';

-- Update the column default so newly inserted profiles never receive the key
-- back in. Mirrors the contents of MODULE_DEFAULTS in lib/constants/modules.ts.
ALTER TABLE public.user_profiles
  ALTER COLUMN module_settings SET DEFAULT '{
    "contacts": true,
    "products": true,
    "inventory": true,
    "purchases": true,
    "suppliers": true,
    "accounting": true,
    "sales_orders": true,
    "communications": true,
    "tax_compliance": true
  }'::jsonb;

COMMENT ON COLUMN public.user_profiles.module_settings IS
  'Per-user module enablement (JSONB). ai_advisor was retired in migration 066.';
