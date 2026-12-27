-- ─── MCP Connectors: scopes, audit log, agent task board ───────────────
-- Adds the data model to power "Connect AI Agent" (Claude / Codex / Cursor)
-- on top of the existing api_tokens (PAT) infrastructure.

-- 1) Extend api_tokens with MCP-aware metadata
ALTER TABLE api_tokens
  ADD COLUMN IF NOT EXISTS agent_kind TEXT,                       -- 'claude' | 'codex' | 'cursor' | 'cline' | 'custom'
  ADD COLUMN IF NOT EXISTS rate_limit_per_min INT NOT NULL DEFAULT 120,
  ADD COLUMN IF NOT EXISTS allowed_tools TEXT[],                  -- whitelist of MCP tool names (NULL = all in scope)
  ADD COLUMN IF NOT EXISTS description TEXT;

-- 2) Audit log for every MCP tool call (drives the usage view in settings)
CREATE TABLE IF NOT EXISTS mcp_tool_calls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token_id UUID REFERENCES api_tokens(id) ON DELETE SET NULL,
  agent_kind TEXT,
  tool_name TEXT NOT NULL,
  arguments JSONB,
  status TEXT NOT NULL,            -- 'ok' | 'denied' | 'error'
  error_message TEXT,
  duration_ms INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_mcp_tool_calls_user_time
  ON mcp_tool_calls(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mcp_tool_calls_token
  ON mcp_tool_calls(token_id);
ALTER TABLE mcp_tool_calls ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users see own tool calls" ON mcp_tool_calls;
CREATE POLICY "Users see own tool calls" ON mcp_tool_calls
  FOR SELECT USING (auth.uid() = user_id);

-- 3) Agent task board — the shared workspace that lets Codex & Claude cowork
CREATE TABLE IF NOT EXISTS agent_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'open',  -- open | claimed | done | cancelled
  priority TEXT NOT NULL DEFAULT 'normal', -- low | normal | high | urgent
  target_agent TEXT,                    -- optional: pin to a specific agent kind
  created_by_agent TEXT,
  claimed_by_agent TEXT,
  claimed_at TIMESTAMPTZ,
  result JSONB,
  notes JSONB NOT NULL DEFAULT '[]'::jsonb,  -- append-only chronological notes
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_agent_tasks_user_status
  ON agent_tasks(user_id, status, created_at DESC);
ALTER TABLE agent_tasks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own agent tasks" ON agent_tasks;
CREATE POLICY "Users manage own agent tasks" ON agent_tasks
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION touch_agent_tasks_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_agent_tasks_updated_at ON agent_tasks;
CREATE TRIGGER trg_agent_tasks_updated_at
  BEFORE UPDATE ON agent_tasks
  FOR EACH ROW EXECUTE FUNCTION touch_agent_tasks_updated_at();
