-- ============================================================
-- Migration 011: Phase 3 Enterprise Fields
-- Adds: user_notifications, stage_id on sales_orders,
--       tracking/payment fields on sales_orders,
--       approval/budget/payment fields on purchase_orders
-- ============================================================

-- ── user_notifications ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS user_notifications (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title       text NOT NULL,
  body        text,
  link        text,
  read        boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_notifications_user ON user_notifications(user_id, read, created_at DESC);

ALTER TABLE user_notifications ENABLE ROW LEVEL SECURITY;

-- PostgreSQL has no CREATE POLICY IF NOT EXISTS.
DROP POLICY IF EXISTS "user_notifications_own" ON user_notifications;
CREATE POLICY "user_notifications_own"
  ON user_notifications FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ── sales_orders: phase 3 columns ────────────────────────────
ALTER TABLE sales_orders
  ADD COLUMN IF NOT EXISTS stage_id         uuid REFERENCES pipeline_stages(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS tracking_number  text,
  ADD COLUMN IF NOT EXISTS carrier          text,
  ADD COLUMN IF NOT EXISTS amount_paid      numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS freight_charges  numeric NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_sales_orders_stage ON sales_orders(stage_id);

-- ── purchase_orders: phase 3 columns ─────────────────────────
ALTER TABLE purchase_orders
  ADD COLUMN IF NOT EXISTS approval_status   text NOT NULL DEFAULT 'draft'
    CHECK (approval_status IN ('draft','pending','approved','rejected')),
  ADD COLUMN IF NOT EXISTS approved_by_name  text,
  ADD COLUMN IF NOT EXISTS approved_at_ts    timestamptz,
  ADD COLUMN IF NOT EXISTS cost_center       text,
  ADD COLUMN IF NOT EXISTS budget_code       text,
  ADD COLUMN IF NOT EXISTS amount_paid       numeric NOT NULL DEFAULT 0;
