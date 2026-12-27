-- ============================================================
-- Migration 016: Documents module extensions
-- ============================================================
-- Adds doc_category, description, order_id, claim_id, supplier_id,
-- purchase_id, tags, updated_at to documents table.
-- purchase_id references purchase_orders (ERP table).
-- ============================================================

-- Add new columns to documents
ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS doc_category TEXT
    CHECK (doc_category IN (
      'receipt','customer_invoice','supplier_invoice','contract','quotation',
      'purchase_order','delivery_order','report','certificate','other'
    )) DEFAULT 'other',
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS order_id UUID REFERENCES public.sales_orders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS claim_id UUID REFERENCES public.claims(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS purchase_id UUID REFERENCES public.purchase_orders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS tags TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Indexes for filtering
CREATE INDEX IF NOT EXISTS idx_documents_doc_category ON public.documents(doc_category);
CREATE INDEX IF NOT EXISTS idx_documents_order_id ON public.documents(order_id);
CREATE INDEX IF NOT EXISTS idx_documents_claim_id ON public.documents(claim_id);
CREATE INDEX IF NOT EXISTS idx_documents_supplier_id ON public.documents(supplier_id);
CREATE INDEX IF NOT EXISTS idx_documents_purchase_id ON public.documents(purchase_id);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_documents_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS documents_updated_at ON public.documents;
CREATE TRIGGER documents_updated_at
  BEFORE UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION update_documents_updated_at();
