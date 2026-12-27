-- ============================================================
-- Migration 013: Shipment Tracking
-- ============================================================

-- 1. Drop the old CHECK constraint on user_integrations.provider
--    and add a new one that includes 'smtp' and 'tracking_api'
ALTER TABLE public.user_integrations
  DROP CONSTRAINT IF EXISTS user_integrations_provider_check;

ALTER TABLE public.user_integrations
  ADD CONSTRAINT user_integrations_provider_check
  CHECK (provider IN ('twilio', 'whatsapp', 'daily', 'smtp', 'tracking_api'));

-- 2. Create shipment_trackings table
CREATE TABLE IF NOT EXISTS public.shipment_trackings (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sales_order_id    UUID        NOT NULL REFERENCES public.sales_orders(id) ON DELETE CASCADE,
  tracking_number   TEXT        NOT NULL,
  carrier           TEXT        NOT NULL,
  carrier_code      TEXT,
  current_status    TEXT        NOT NULL DEFAULT 'pending'
                    CHECK (current_status IN (
                      'pending','info_received','in_transit','out_for_delivery',
                      'delivered','exception','expired','unknown'
                    )),
  estimated_delivery TIMESTAMPTZ,
  last_checked_at   TIMESTAMPTZ,
  tracking_events   JSONB       NOT NULL DEFAULT '[]',
  tracking_url      TEXT,
  raw_response      JSONB,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.shipment_trackings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own shipment trackings"
  ON public.shipment_trackings FOR ALL
  USING (auth.uid() = user_id);

-- 3. Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON public.shipment_trackings TO authenticated;
