-- Products table
CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name text NOT NULL,
  description text,
  sku text,
  price numeric(12,2),
  currency text DEFAULT 'USD',
  category text,
  tags text[] DEFAULT '{}',
  images text[] DEFAULT '{}',
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own products" ON products
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Product documents junction (link documents to products)
CREATE TABLE IF NOT EXISTS product_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid REFERENCES products(id) ON DELETE CASCADE NOT NULL,
  document_id uuid REFERENCES documents(id) ON DELETE CASCADE NOT NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  created_at timestamptz DEFAULT now(),
  UNIQUE(product_id, document_id)
);

ALTER TABLE product_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own product_documents" ON product_documents
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Product chunks for RAG
CREATE TABLE IF NOT EXISTS product_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  product_id uuid REFERENCES products(id) ON DELETE CASCADE NOT NULL,
  chunk_text text NOT NULL,
  chunk_index integer NOT NULL,
  embedding vector(1536),
  metadata jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE product_chunks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own product_chunks" ON product_chunks
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- IVFFlat index for cosine similarity search on product_chunks
CREATE INDEX IF NOT EXISTS product_chunks_embedding_idx
  ON product_chunks USING ivfflat (embedding vector_cosine_ops) WITH (lists = 50);

-- Search function for product RAG
CREATE OR REPLACE FUNCTION search_products(
  p_user_id uuid,
  p_query_embedding vector(1536),
  p_match_count integer DEFAULT 5,
  p_product_id uuid DEFAULT NULL
)
RETURNS TABLE(
  id uuid,
  product_id uuid,
  chunk_text text,
  chunk_index integer,
  metadata jsonb,
  similarity float
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    pc.id,
    pc.product_id,
    pc.chunk_text,
    pc.chunk_index,
    pc.metadata,
    1 - (pc.embedding <=> p_query_embedding) AS similarity
  FROM product_chunks pc
  WHERE pc.user_id = p_user_id
    AND (p_product_id IS NULL OR pc.product_id = p_product_id)
    AND pc.embedding IS NOT NULL
  ORDER BY pc.embedding <=> p_query_embedding
  LIMIT p_match_count;
END;
$$;

-- Updated_at trigger for products
CREATE TRIGGER update_products_updated_at
  BEFORE UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Add columns to documents for lead/deal linking if not present
ALTER TABLE documents ADD COLUMN IF NOT EXISTS lead_id uuid REFERENCES leads(id) ON DELETE SET NULL;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS deal_id uuid REFERENCES deals(id) ON DELETE SET NULL;

-- Add columns to notes for lead linking if not present
ALTER TABLE notes ADD COLUMN IF NOT EXISTS lead_id uuid REFERENCES leads(id) ON DELETE SET NULL;

-- Add job_title to contacts if not present
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS job_title text;

-- Add notification_settings to profiles if not present
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS notification_settings jsonb DEFAULT '{}';
