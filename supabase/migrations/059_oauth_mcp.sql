-- ─── OAuth 2.1 + PKCE for the MCP endpoint ─────────────────────────────────
-- Implements the storage primitives needed for Claude Desktop / Codex Desktop /
-- ChatGPT Desktop to discover OPC via /.well-known/oauth-* and authorise users
-- with one browser click instead of asking them to paste a PAT.
--
-- Spec coverage:
--   • RFC 7591 — Dynamic Client Registration   → oauth_clients
--   • RFC 7636 — PKCE                          → oauth_authorization_codes.code_challenge*
--   • RFC 6749 — OAuth 2.0 access tokens       → oauth_access_tokens
--   • RFC 8414 — Authorization Server Metadata → static endpoint, no DB row
--   • RFC 9728 — Protected Resource Metadata   → static endpoint, no DB row

-- 1) Dynamically registered MCP clients (one row per Claude Desktop install / etc.)
CREATE TABLE IF NOT EXISTS oauth_clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id TEXT NOT NULL UNIQUE,                 -- random opaque id, e.g. mcp_client_xxx
  client_secret_hash TEXT,                        -- NULL when token_endpoint_auth_method = 'none' (PKCE-only)
  client_name TEXT,                               -- "Claude Desktop", "Codex Desktop", "Cursor", ...
  redirect_uris TEXT[] NOT NULL,
  grant_types TEXT[] NOT NULL DEFAULT ARRAY['authorization_code', 'refresh_token'],
  response_types TEXT[] NOT NULL DEFAULT ARRAY['code'],
  token_endpoint_auth_method TEXT NOT NULL DEFAULT 'none', -- 'none' | 'client_secret_basic' | 'client_secret_post'
  scope TEXT,                                     -- space-separated default scope
  software_id TEXT,
  software_version TEXT,
  logo_uri TEXT,
  client_uri TEXT,
  policy_uri TEXT,
  tos_uri TEXT,
  registration_access_token_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_oauth_clients_client_id ON oauth_clients(client_id);

-- 2) Short-lived authorization codes (≤ 10 minutes) bound to PKCE challenge
CREATE TABLE IF NOT EXISTS oauth_authorization_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code_hash TEXT NOT NULL UNIQUE,                 -- SHA-256 of the issued code
  client_id TEXT NOT NULL REFERENCES oauth_clients(client_id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  redirect_uri TEXT NOT NULL,
  scope TEXT,                                     -- space-separated granted scopes
  code_challenge TEXT NOT NULL,                   -- RFC 7636
  code_challenge_method TEXT NOT NULL DEFAULT 'S256',
  resource TEXT,                                  -- RFC 8707 resource indicator
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,                            -- single-use enforcement
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_oauth_codes_client ON oauth_authorization_codes(client_id);
CREATE INDEX IF NOT EXISTS idx_oauth_codes_user ON oauth_authorization_codes(user_id);
CREATE INDEX IF NOT EXISTS idx_oauth_codes_expiry ON oauth_authorization_codes(expires_at);

-- 3) Access tokens (and matching refresh tokens) issued from successful exchanges.
--    Mirrors `api_tokens` so the existing PAT validator can transparently accept them.
CREATE TABLE IF NOT EXISTS oauth_access_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  access_token_hash TEXT NOT NULL UNIQUE,         -- SHA-256 of bearer
  refresh_token_hash TEXT UNIQUE,                 -- SHA-256, NULL if not issued
  client_id TEXT NOT NULL REFERENCES oauth_clients(client_id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  scope TEXT NOT NULL DEFAULT '',
  resource TEXT,                                  -- RFC 8707 audience binding
  access_token_expires_at TIMESTAMPTZ NOT NULL,
  refresh_token_expires_at TIMESTAMPTZ,
  revoked BOOLEAN NOT NULL DEFAULT false,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_oauth_access_tokens_user ON oauth_access_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_oauth_access_tokens_client ON oauth_access_tokens(client_id);
CREATE INDEX IF NOT EXISTS idx_oauth_access_tokens_expiry ON oauth_access_tokens(access_token_expires_at);

-- 4) RLS — service role bypasses for the OAuth flow; user-scoped policies for
--    direct read access via /rest/v1.
ALTER TABLE oauth_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE oauth_authorization_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE oauth_access_tokens ENABLE ROW LEVEL SECURITY;

-- oauth_clients holds raw client secret hashes — never expose via PostgREST.
DROP POLICY IF EXISTS "oauth_clients_no_public_access" ON oauth_clients;
CREATE POLICY "oauth_clients_no_public_access" ON oauth_clients
  FOR ALL
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS "Users can view their own oauth tokens" ON oauth_access_tokens;
CREATE POLICY "Users can view their own oauth tokens" ON oauth_access_tokens
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can revoke their own oauth tokens" ON oauth_access_tokens;
CREATE POLICY "Users can revoke their own oauth tokens" ON oauth_access_tokens
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view their own auth codes" ON oauth_authorization_codes;
CREATE POLICY "Users can view their own auth codes" ON oauth_authorization_codes
  FOR SELECT USING (auth.uid() = user_id);

-- 5) Touch trigger for oauth_clients.updated_at — search_path locked.
CREATE OR REPLACE FUNCTION touch_oauth_clients_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_oauth_clients_updated_at ON oauth_clients;
CREATE TRIGGER trg_oauth_clients_updated_at
  BEFORE UPDATE ON oauth_clients
  FOR EACH ROW EXECUTE FUNCTION touch_oauth_clients_updated_at();

-- 6) Cleanup helper — purge expired auth codes (called via cron or pg_cron).
CREATE OR REPLACE FUNCTION purge_expired_oauth_codes()
RETURNS void
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  DELETE FROM oauth_authorization_codes WHERE expires_at < now() - INTERVAL '1 hour';
END;
$$;
