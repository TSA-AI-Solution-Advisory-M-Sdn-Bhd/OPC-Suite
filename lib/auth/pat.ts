import { createHash, randomBytes } from "crypto";
import { getAdminClient } from "@/lib/supabase/admin";

const PAT_PREFIX = "opc_pat_";

export function generatePAT(): { token: string; hash: string; prefix: string } {
  const raw = randomBytes(32).toString("hex");
  const token = `${PAT_PREFIX}${raw}`;
  const hash = createHash("sha256").update(token).digest("hex");
  const prefix = token.slice(0, 16);
  return { token, hash, prefix };
}

export function hashPAT(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function isPAT(token: string): boolean {
  return token.startsWith(PAT_PREFIX);
}

export interface PATOwner {
  userId: string;
  email: string | null;
  tokenId?: string;
  scopes?: string[];
  allowedTools?: string[] | null;
  agentKind?: string | null;
}

// In-memory cache: avoid hammering Supabase on every MCP tool call.
// MCP clients fire many requests in rapid succession (initialize → tools/list →
// tools/call …) and previously each one re-ran two DB round-trips per request.
// A short TTL keeps revocation latency acceptable while collapsing 10+ DB
// queries into a single hit per minute per token.
const PAT_CACHE_TTL_MS = 60_000;
interface CacheEntry {
  owner: PATOwner;
  expiry: number;
}
const patCache = new Map<string, CacheEntry>();

function getCachedOwner(hash: string): PATOwner | null {
  const entry = patCache.get(hash);
  if (!entry) return null;
  if (entry.expiry < Date.now()) {
    patCache.delete(hash);
    return null;
  }
  return entry.owner;
}

function setCachedOwner(hash: string, owner: PATOwner) {
  patCache.set(hash, { owner, expiry: Date.now() + PAT_CACHE_TTL_MS });
}

/**
 * Validate a PAT and return the owner (user_id + email + scopes) if valid.
 * Updates last_used_at on success. Returns null for invalid / revoked / expired tokens.
 *
 * Results are cached in memory for 60s to avoid re-querying Supabase on every
 * MCP request. Revoked/expired checks always honour the cached payload's source
 * because the DB row is the only place revoked/expires_at are stored — but
 * because cached entries expire within a minute, revocation propagates quickly.
 */
export async function validatePAT(token: string): Promise<PATOwner | null> {
  const hash = hashPAT(token);

  const cached = getCachedOwner(hash);
  if (cached) return cached;

  const admin = getAdminClient();
  const { data, error } = await admin
    .from("api_tokens")
    .select("id, user_id, revoked, expires_at, scopes, allowed_tools, agent_kind")
    .eq("token_hash", hash)
    .maybeSingle();

  if (error || !data) return null;
  if (data.revoked) return null;
  if (data.expires_at && new Date(data.expires_at) < new Date()) return null;

  admin
    .from("api_tokens")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", data.id)
    .then(() => {}, () => {});

  let email: string | null = null;
  try {
    const { data: userResp } = await admin.auth.admin.getUserById(data.user_id);
    email = userResp?.user?.email ?? null;
  } catch {
    // email is optional
  }

  const owner: PATOwner = {
    userId: data.user_id,
    email,
    tokenId: data.id,
    scopes: (data.scopes as string[] | null) ?? ["all"],
    allowedTools: (data.allowed_tools as string[] | null) ?? null,
    agentKind: (data.agent_kind as string | null) ?? null,
  };

  setCachedOwner(hash, owner);
  return owner;
}

/**
 * MCP scope catalog. Each scope grants a coarse permission group used by both
 * the hosted MCP endpoint and direct REST routes that opt-in to scope checks.
 *
 * Scope hierarchy: "all" grants every scope. A scope with ".write" implicitly
 * grants the matching ".read" scope.
 */
export const MCP_SCOPES = [
  "contacts.read",
  "contacts.write",
  "products.read",
  "products.write",
  "inventory.read",
  "inventory.write",
  "sales.read",
  "sales.write",
  "purchases.read",
  "purchases.write",
  "suppliers.read",
  "suppliers.write",
  "quotations.read",
  "quotations.write",
  "accounting.read",
  "accounting.write",
  "hrm.read",
  "hrm.write",
  "payroll.read",
  "payroll.write",
  "projects.read",
  "projects.write",
  "documents.read",
  "documents.write",
  "leads.read",
  "leads.write",
  "deals.read",
  "deals.write",
  "activities.read",
  "activities.write",
  "notes.read",
  "notes.write",
  "calendar.read",
  "calendar.write",
  "claims.read",
  "claims.write",
  // Returns and expense claims share the `claims` table but are separate
  // modules, so they get separate scopes. `claims.*` remains as the umbrella
  // that grants both — every token issued before the split carries it.
  "returns.read",
  "returns.write",
  "expenses.read",
  "expenses.write",
  "tax.read",
  "tax.write",
  "pos.read",
  "pos.write",
  "agent-tasks.read",
  "agent-tasks.write",
] as const;

export type McpScope = (typeof MCP_SCOPES)[number];

/**
 * `claims.*` is the umbrella over `returns.*` and `expenses.*`.
 *
 * Both directions matter:
 *   - holding `claims.write` grants returns *and* expenses, so tokens issued
 *     before the split keep working unchanged
 *   - holding either half satisfies a `claims.*` requirement, so a token
 *     scoped to expense claims alone still sees the claim tools; the routes
 *     then enforce the specific half against the claim's `claim_type`
 */
const CLAIM_UMBRELLA: Record<string, string[]> = {
  "claims.read": ["returns.read", "expenses.read"],
  "claims.write": ["returns.write", "expenses.write"],
};

export function hasScope(granted: string[] | undefined | null, required: McpScope): boolean {
  if (!granted || granted.length === 0) return false;
  if (granted.includes("all")) return true;
  if (granted.includes(required)) return true;

  // .write implicitly grants .read on the same resource
  if (required.endsWith(".read")) {
    const writeForm = required.replace(/\.read$/, ".write");
    if (granted.includes(writeForm)) return true;
  }

  // Either half satisfies the umbrella.
  const halves = CLAIM_UMBRELLA[required];
  if (halves?.some((h) => granted.includes(h))) return true;
  if (required === "claims.read" && (granted.includes("returns.write") || granted.includes("expenses.write"))) {
    return true;
  }

  // The umbrella satisfies either half.
  if (required.startsWith("returns.") || required.startsWith("expenses.")) {
    const action = required.endsWith(".write") ? "write" : "read";
    if (granted.includes(`claims.${action}`)) return true;
    if (action === "read" && granted.includes("claims.write")) return true;
    if (action === "read") {
      const writeForm = required.replace(/\.read$/, ".write");
      if (granted.includes(writeForm)) return true;
    }
  }

  return false;
}
