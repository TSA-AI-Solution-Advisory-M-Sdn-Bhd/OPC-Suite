-- ====================================================
-- 000: user_profiles — CREATE TABLE IF NOT EXISTS
-- Ensures user_profiles is reproducible from migrations.
-- ====================================================

CREATE TABLE IF NOT EXISTS user_profiles (
  id                          uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name                   text,
  avatar_url                  text,
  is_admin                    boolean NOT NULL DEFAULT false,
  created_at                  timestamptz NOT NULL DEFAULT now(),
  automation_settings         jsonb DEFAULT '{"tax_enabled": true, "auto_send_enabled": true, "inventory_enabled": true, "accounting_enabled": true}'::jsonb,
  module_settings             jsonb DEFAULT '{"contacts": true, "products": true, "inventory": true, "purchases": true, "suppliers": true, "accounting": true, "ai_advisor": true, "sales_orders": true, "communications": true, "tax_compliance": true}'::jsonb,
  tax_api_config              jsonb DEFAULT '{}'::jsonb,
  notification_settings       jsonb DEFAULT '{}'::jsonb,
  lang_pref                   text DEFAULT 'en',
  default_currency            text DEFAULT 'USD',
  onboarding_completed        boolean NOT NULL DEFAULT false,
  industry                    text,
  country_code                text DEFAULT 'MY',
  company_name                text,
  company_logo_url            text,
  company_address             text,
  company_phone               text,
  company_email               text,
  company_registration        text,
  company_tax_id              text,
  payment_gateway_id          text,
  payment_gateway_credentials jsonb DEFAULT '{}'::jsonb,
  ai_provider                 text DEFAULT 'openai',
  ai_api_key_encrypted        text,
  ai_model_preference         text,
  rag_top_k                   integer DEFAULT 5,
  default_advisor             text DEFAULT 'sales',
  quotation_settings          jsonb DEFAULT '{}'::jsonb
);

ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'user_profiles' AND policyname = 'Users can view own profile') THEN
    CREATE POLICY "Users can view own profile" ON user_profiles FOR SELECT USING (auth.uid() = id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'user_profiles' AND policyname = 'Users can update own profile') THEN
    CREATE POLICY "Users can update own profile" ON user_profiles FOR UPDATE USING (auth.uid() = id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'user_profiles' AND policyname = 'Users can insert own profile') THEN
    CREATE POLICY "Users can insert own profile" ON user_profiles FOR INSERT WITH CHECK (auth.uid() = id);
  END IF;
END $$;
