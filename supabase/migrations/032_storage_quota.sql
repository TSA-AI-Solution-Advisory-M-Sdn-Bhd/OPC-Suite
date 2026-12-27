-- Storage quota tracking per user
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS storage_quota_gb integer NOT NULL DEFAULT 5;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS storage_used_bytes bigint NOT NULL DEFAULT 0;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS document_settings jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN user_profiles.storage_quota_gb IS 'Storage quota in GB (default 5 for Business plan)';
COMMENT ON COLUMN user_profiles.storage_used_bytes IS 'Total bytes consumed by uploaded documents';

-- Backfill existing usage
UPDATE user_profiles
SET storage_used_bytes = COALESCE(
  (SELECT SUM(size_bytes) FROM documents WHERE documents.user_id = user_profiles.id),
  0
);

-- Atomic counter for storage usage (supports positive = increment, negative = decrement)
CREATE OR REPLACE FUNCTION increment_storage_used(p_user_id uuid, p_bytes bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  UPDATE user_profiles
  SET storage_used_bytes = GREATEST(0, storage_used_bytes + p_bytes)
  WHERE id = p_user_id;
END;
$$;
