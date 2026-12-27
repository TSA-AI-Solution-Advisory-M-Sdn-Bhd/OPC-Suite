/**
 * Validates an OAuth 2.1 access token issued by /oauth/token and returns the
 * same `PATOwner` shape the PAT validator returns, so MCP routing code does
 * not need to special-case OAuth.
 *
 * Like the PAT validator, results are cached in memory for 60s to keep the
 * MCP request path fast.
 */
import { createHash } from "crypto";
import { getAdminClient } from "@/lib/supabase/admin";
import type { PATOwner } from "@/lib/auth/pat";

const OAUTH_PREFIX = "opc_oat_";

export function isOAuthAccessToken(token: string): boolean {
  return token.startsWith(OAUTH_PREFIX);
}

const OAUTH_CACHE_TTL_MS = 60_000;
interface CacheEntry {
  owner: PATOwner;
  expiry: number;
}
const oauthCache = new Map<string, CacheEntry>();

function hashSha256(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

interface OAuthAccessRow {
  id: string;
  client_id: string;
  user_id: string;
  scope: string;
  resource: string | null;
  access_token_expires_at: string;
  revoked: boolean;
}

interface OAuthClientRow {
  client_name: string | null;
}

export async function validateOAuthAccessToken(token: string): Promise<PATOwner | null> {
  const hash = hashSha256(token);

  const cached = oauthCache.get(hash);
  if (cached && cached.expiry > Date.now()) return cached.owner;

  const admin = getAdminClient();
  const { data, error } = await admin
    .from("oauth_access_tokens")
    .select("id, client_id, user_id, scope, resource, access_token_expires_at, revoked")
    .eq("access_token_hash", hash)
    .maybeSingle<OAuthAccessRow>();

  if (error || !data) return null;
  if (data.revoked) return null;
  if (new Date(data.access_token_expires_at) < new Date()) return null;

  // Touch last_used_at without blocking on it
  admin
    .from("oauth_access_tokens")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", data.id)
    .then(() => {}, () => {});

  // Resolve email + agent_kind for the audit log
  let email: string | null = null;
  try {
    const userResp = await admin.auth.admin.getUserById(data.user_id);
    email = userResp.data?.user?.email ?? null;
  } catch {
    /* email is optional */
  }

  let agentKind: string | null = null;
  try {
    const { data: clientRow } = await admin
      .from("oauth_clients")
      .select("client_name")
      .eq("client_id", data.client_id)
      .maybeSingle<OAuthClientRow>();
    agentKind = clientRow?.client_name ?? null;
  } catch {
    /* agent kind is optional */
  }

  const scopes = data.scope.split(/\s+/).filter(Boolean);
  const owner: PATOwner = {
    userId: data.user_id,
    email,
    tokenId: data.id,
    scopes: scopes.length > 0 ? scopes : ["all"],
    allowedTools: null,
    agentKind,
  };

  oauthCache.set(hash, { owner, expiry: Date.now() + OAUTH_CACHE_TTL_MS });
  return owner;
}
