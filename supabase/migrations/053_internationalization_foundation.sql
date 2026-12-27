-- =============================================================================
-- 053 — Internationalization foundation
--
-- Purpose:
--   1. Add locale / timezone / fiscal-year fields to user_profiles so every
--      report, due date, and formatted number respects the user's region.
--   2. Add structured address + tax_id + i18n fields to contacts & suppliers
--      so we can validate VAT/GST/TIN, route invoices in the buyer's language,
--      and produce country-specific document formats.
--   3. Snapshot FX rates on every multi-currency document so historical reports
--      don't shift when rates move.
--   4. Create a fx_rates cache table that lib/fx writes to so we don't hammer
--      external rate APIs on every request.
--
-- These columns are ADDITIVE only — nothing existing is renamed or dropped, so
-- this migration is safe to apply on production without downtime.
-- =============================================================================

-- ─── 1. user_profiles ────────────────────────────────────────────────────────
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS timezone                 TEXT     DEFAULT 'UTC',
  ADD COLUMN IF NOT EXISTS locale                   TEXT     DEFAULT 'en-US',
  ADD COLUMN IF NOT EXISTS fiscal_year_start_month  INT      DEFAULT 1,
  ADD COLUMN IF NOT EXISTS business_type            TEXT,
  ADD COLUMN IF NOT EXISTS employee_size            TEXT,
  ADD COLUMN IF NOT EXISTS company_country_code     TEXT,
  ADD COLUMN IF NOT EXISTS tax_inclusive_pricing    BOOLEAN  DEFAULT FALSE;

ALTER TABLE public.user_profiles
  DROP CONSTRAINT IF EXISTS user_profiles_fiscal_year_month_chk;
ALTER TABLE public.user_profiles
  ADD CONSTRAINT user_profiles_fiscal_year_month_chk
    CHECK (fiscal_year_start_month BETWEEN 1 AND 12);

ALTER TABLE public.user_profiles
  DROP CONSTRAINT IF EXISTS user_profiles_business_type_chk;
ALTER TABLE public.user_profiles
  ADD CONSTRAINT user_profiles_business_type_chk
    CHECK (business_type IS NULL OR business_type IN ('service', 'product', 'retail', 'hybrid', 'digital'));

ALTER TABLE public.user_profiles
  DROP CONSTRAINT IF EXISTS user_profiles_employee_size_chk;
ALTER TABLE public.user_profiles
  ADD CONSTRAINT user_profiles_employee_size_chk
    CHECK (employee_size IS NULL OR employee_size IN ('solo', 'contractors', 'small_team', 'mid_team'));

COMMENT ON COLUMN public.user_profiles.timezone IS
  'IANA timezone identifier (e.g. Asia/Kuala_Lumpur, America/New_York). Used for date display + cron triggers.';
COMMENT ON COLUMN public.user_profiles.locale IS
  'BCP-47 locale tag (e.g. en-US, zh-CN, ja-JP). Drives number/date formatting + UI language.';
COMMENT ON COLUMN public.user_profiles.fiscal_year_start_month IS
  'Month (1-12) when the user''s financial year begins. 1 = calendar year (MY/SG/CN), 4 = UK/AU/IN/JP, 10 = US federal.';
COMMENT ON COLUMN public.user_profiles.business_type IS
  'Persona used to pick default modules during onboarding. service/product/retail/hybrid/digital.';
COMMENT ON COLUMN public.user_profiles.tax_inclusive_pricing IS
  'TRUE = prices on quotes/invoices INCLUDE tax (EU/JP/AU convention). FALSE = exclusive (US convention).';

-- ─── 2. contacts ─────────────────────────────────────────────────────────────
ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS country_code         TEXT,
  ADD COLUMN IF NOT EXISTS address_line_1       TEXT,
  ADD COLUMN IF NOT EXISTS address_line_2       TEXT,
  ADD COLUMN IF NOT EXISTS city                 TEXT,
  ADD COLUMN IF NOT EXISTS state_region         TEXT,
  ADD COLUMN IF NOT EXISTS postal_code          TEXT,
  ADD COLUMN IF NOT EXISTS tax_id               TEXT,
  ADD COLUMN IF NOT EXISTS tax_id_country       TEXT,
  ADD COLUMN IF NOT EXISTS tax_id_valid         BOOLEAN,
  ADD COLUMN IF NOT EXISTS tax_id_validated_at  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS preferred_language   TEXT,
  ADD COLUMN IF NOT EXISTS preferred_currency   TEXT,
  ADD COLUMN IF NOT EXISTS timezone             TEXT,
  ADD COLUMN IF NOT EXISTS is_business          BOOLEAN DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_contacts_country_code ON public.contacts(country_code);
CREATE INDEX IF NOT EXISTS idx_contacts_tax_id       ON public.contacts(tax_id) WHERE tax_id IS NOT NULL;

COMMENT ON COLUMN public.contacts.country_code IS 'ISO-3166-1 alpha-2 (e.g. MY, US, DE).';
COMMENT ON COLUMN public.contacts.tax_id IS
  'Customer tax ID — EU VAT, US EIN/SSN, UK VAT, IN GSTIN, MY TIN, etc. Validated via /api/tax-id/verify.';

-- ─── 3. suppliers ────────────────────────────────────────────────────────────
ALTER TABLE public.suppliers
  ADD COLUMN IF NOT EXISTS country_code         TEXT,
  ADD COLUMN IF NOT EXISTS address_line_1       TEXT,
  ADD COLUMN IF NOT EXISTS address_line_2       TEXT,
  ADD COLUMN IF NOT EXISTS city                 TEXT,
  ADD COLUMN IF NOT EXISTS state_region         TEXT,
  ADD COLUMN IF NOT EXISTS postal_code          TEXT,
  ADD COLUMN IF NOT EXISTS tax_id               TEXT,
  ADD COLUMN IF NOT EXISTS tax_id_country       TEXT,
  ADD COLUMN IF NOT EXISTS tax_id_valid         BOOLEAN,
  ADD COLUMN IF NOT EXISTS tax_id_validated_at  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS preferred_language   TEXT;

CREATE INDEX IF NOT EXISTS idx_suppliers_country_code ON public.suppliers(country_code);

-- ─── 4. Multi-currency snapshot columns on transaction docs ──────────────────
-- Pattern: every document already has `currency` + `total`. We add:
--   - base_currency           : snapshot of user's home currency at doc creation
--   - fx_rate_to_base         : 1 unit of doc currency = N units of base
--   - base_currency_total     : total expressed in base currency (for reports)
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'quotations',
    'sales_orders',
    'purchases',
    'payment_records',
    'claims',
    'tax_invoices'
  ]
  LOOP
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = tbl) THEN
      EXECUTE format('ALTER TABLE public.%I
        ADD COLUMN IF NOT EXISTS base_currency       TEXT,
        ADD COLUMN IF NOT EXISTS fx_rate_to_base     NUMERIC(20, 10) DEFAULT 1,
        ADD COLUMN IF NOT EXISTS base_currency_total NUMERIC(18, 4)', tbl);
    END IF;
  END LOOP;
END $$;

-- ─── 5. fx_rates cache table ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.fx_rates (
  base       TEXT        NOT NULL,
  quote      TEXT        NOT NULL,
  as_of      DATE        NOT NULL,
  rate       NUMERIC(20, 10) NOT NULL,
  source     TEXT        NOT NULL DEFAULT 'frankfurter',
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (base, quote, as_of)
);

CREATE INDEX IF NOT EXISTS idx_fx_rates_as_of ON public.fx_rates(as_of DESC);

-- FX rates are public reference data — RLS would just add latency for no security
-- benefit since the table doesn't contain any user-specific information.
ALTER TABLE public.fx_rates ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'fx_rates' AND policyname = 'fx_rates_select_authenticated') THEN
    CREATE POLICY "fx_rates_select_authenticated" ON public.fx_rates
      FOR SELECT USING (auth.role() = 'authenticated');
  END IF;
END $$;

GRANT SELECT ON public.fx_rates TO authenticated;

COMMENT ON TABLE public.fx_rates IS
  'Cached daily FX rates. base = home currency (e.g. USD). quote = foreign currency. rate = 1 base = N quote.';

-- ─── 6. Tax-ID verification audit (for compliance trail) ─────────────────────
CREATE TABLE IF NOT EXISTS public.tax_id_verifications (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  scope           TEXT        NOT NULL, -- 'contact' | 'supplier' | 'self'
  scope_id        UUID,
  country_code    TEXT        NOT NULL,
  tax_id          TEXT        NOT NULL,
  is_valid        BOOLEAN     NOT NULL,
  name_match      TEXT,
  address_match   TEXT,
  raw_response    JSONB,
  source          TEXT        NOT NULL, -- 'vies' | 'hmrc' | 'abr' | 'gstn' | 'irs' | 'lhdn' | 'manual'
  verified_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tax_id_verifications_user ON public.tax_id_verifications(user_id);
CREATE INDEX IF NOT EXISTS idx_tax_id_verifications_lookup
  ON public.tax_id_verifications(scope, scope_id, verified_at DESC);

ALTER TABLE public.tax_id_verifications ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'tax_id_verifications' AND policyname = 'tax_id_verifications_owner') THEN
    CREATE POLICY "tax_id_verifications_owner" ON public.tax_id_verifications
      FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tax_id_verifications TO authenticated;

COMMENT ON TABLE public.tax_id_verifications IS
  'Audit log of tax-ID verifications. Required by EU VAT regulations: when accepting reverse-charge on a B2B invoice you must keep evidence the VAT ID was valid at the time of supply.';
