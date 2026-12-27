-- ============================================================
-- Migration 010: Enterprise Fields
-- Adds: supplier link on inventory, richer SO/PO/supplier fields,
--       supplier_products junction, module_settings on user_profiles,
--       sales_order pipeline stage support
-- ============================================================

-- ── inventory_items: new enterprise columns ──────────────────
ALTER TABLE inventory_items
  ADD COLUMN IF NOT EXISTS supplier_id     uuid REFERENCES suppliers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS lead_time_days  int,
  ADD COLUMN IF NOT EXISTS max_stock_level numeric,
  ADD COLUMN IF NOT EXISTS category        text,
  ADD COLUMN IF NOT EXISTS barcode         text;

CREATE INDEX IF NOT EXISTS idx_inventory_items_supplier ON inventory_items(supplier_id);

-- ── sales_orders: new enterprise columns ─────────────────────
ALTER TABLE sales_orders
  ADD COLUMN IF NOT EXISTS customer_po_number text,
  ADD COLUMN IF NOT EXISTS salesperson        text,
  ADD COLUMN IF NOT EXISTS payment_terms      text,
  ADD COLUMN IF NOT EXISTS billing_address    text,
  ADD COLUMN IF NOT EXISTS reference_number   text,
  ADD COLUMN IF NOT EXISTS priority           text DEFAULT 'normal'
    CHECK (priority IN ('low','normal','high','urgent'));

-- ── purchase_orders: new enterprise columns ───────────────────
ALTER TABLE purchase_orders
  ADD COLUMN IF NOT EXISTS shipping_address  text,
  ADD COLUMN IF NOT EXISTS freight_charges   numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS approved_by       uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS approved_at       timestamptz,
  ADD COLUMN IF NOT EXISTS notes             text;

-- ── purchase_order_items: discount & tax per line ─────────────
ALTER TABLE purchase_order_items
  ADD COLUMN IF NOT EXISTS discount_pct numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_rate     numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_code     text;

-- ── suppliers: new enterprise columns ────────────────────────
ALTER TABLE suppliers
  ADD COLUMN IF NOT EXISTS tax_id       text,
  ADD COLUMN IF NOT EXISTS website      text,
  ADD COLUMN IF NOT EXISTS bank_account text,
  ADD COLUMN IF NOT EXISTS credit_limit numeric,
  ADD COLUMN IF NOT EXISTS lead_time_days int,
  ADD COLUMN IF NOT EXISTS category     text,
  ADD COLUMN IF NOT EXISTS country      text;

-- ── supplier_products junction table ──────────────────────────
CREATE TABLE IF NOT EXISTS supplier_products (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  supplier_id uuid REFERENCES suppliers(id) ON DELETE CASCADE NOT NULL,
  product_id  uuid REFERENCES products(id)  ON DELETE CASCADE NOT NULL,
  created_at  timestamptz DEFAULT now() NOT NULL,
  UNIQUE(supplier_id, product_id)
);

ALTER TABLE supplier_products ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'supplier_products' AND policyname = 'Users manage own supplier_products'
  ) THEN
    CREATE POLICY "Users manage own supplier_products"
      ON supplier_products FOR ALL
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_supplier_products_supplier ON supplier_products(supplier_id);
CREATE INDEX IF NOT EXISTS idx_supplier_products_product  ON supplier_products(product_id);

-- ── user_profiles: module_settings jsonb ──────────────────────
ALTER TABLE user_profiles
  ADD COLUMN IF NOT EXISTS module_settings jsonb DEFAULT '{
    "contacts":true,
    "products":true,
    "inventory":true,
    "sales_orders":true,
    "purchases":true,
    "suppliers":true,
    "accounting":true,
    "tax_compliance":true,
    "communications":true,
    "ai_advisor":true
  }'::jsonb;

-- ── pipeline_stages: allow sales_order type ───────────────────
-- Drop the old check constraint (if it exists) and recreate with new values
DO $$ BEGIN
  -- Remove existing check constraint on type if any
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname LIKE '%pipeline_stages%type%'
      AND contype = 'c'
  ) THEN
    ALTER TABLE pipeline_stages DROP CONSTRAINT IF EXISTS pipeline_stages_type_check;
  END IF;

  -- Add updated constraint allowing sales_order as a stage type
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'pipeline_stages_type_check_v2'
  ) THEN
    ALTER TABLE pipeline_stages
      ADD CONSTRAINT pipeline_stages_type_check_v2
      CHECK (type IN ('lead', 'deal', 'sales_order'));
  END IF;
END $$;
