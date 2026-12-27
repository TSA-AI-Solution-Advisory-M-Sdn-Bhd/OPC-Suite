-- =============================================================================
-- 054 — FX columns on purchase_orders
--
-- Migration 053 only patched a table called `purchases` (which doesn't exist
-- in this codebase — the real table is `purchase_orders`). This migration
-- adds the same three FX-snapshot columns to purchase_orders so cross-
-- currency procurement reports stay accurate.
-- =============================================================================

ALTER TABLE public.purchase_orders
  ADD COLUMN IF NOT EXISTS base_currency       TEXT,
  ADD COLUMN IF NOT EXISTS fx_rate_to_base     NUMERIC(20, 10) DEFAULT 1,
  ADD COLUMN IF NOT EXISTS base_currency_total NUMERIC(18, 4);

COMMENT ON COLUMN public.purchase_orders.fx_rate_to_base IS
  'Snapshot of 1 unit currency = N units base_currency at the time the PO was created. Never recomputed.';
