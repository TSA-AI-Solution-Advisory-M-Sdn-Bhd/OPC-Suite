import { NextRequest, NextResponse } from "next/server";
import { generatePAT, MCP_SCOPES } from "@/lib/auth/pat";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

const VALID_AGENT_KINDS = new Set([
  "claude",
  "claude-code",
  "codex",
  "codex-desktop",
  "gemini",
  "deepseek",
  "hermes",
  "openclaw",
  "openhuman",
  "custom",
]);

export async function GET() {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data, error } = await supabase
    .from("api_tokens")
    .select(
      "id, name, token_prefix, scopes, allowed_tools, agent_kind, description, last_used_at, expires_at, revoked, created_at"
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(req: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await req.json().catch(() => ({}));
  const name = (body.name as string) || "Default";
  const description = typeof body.description === "string" ? body.description : null;
  const expiresInDays = body.expires_in_days as number | undefined;

  const rawAgentKind = typeof body.agent_kind === "string" ? body.agent_kind : null;
  const agent_kind = rawAgentKind && VALID_AGENT_KINDS.has(rawAgentKind) ? rawAgentKind : null;

  const allowedScopes = new Set<string>([...MCP_SCOPES, "all"]);
  let scopes: string[] = ["all"];
  if (Array.isArray(body.scopes) && body.scopes.length > 0) {
    const cleaned = (body.scopes as unknown[])
      .filter((s): s is string => typeof s === "string")
      .filter((s) => allowedScopes.has(s));
    if (cleaned.length > 0) scopes = cleaned;
  }

  let allowed_tools: string[] | null = null;
  if (Array.isArray(body.allowed_tools)) {
    const cleaned = (body.allowed_tools as unknown[])
      .filter((s): s is string => typeof s === "string" && s.length > 0);
    if (cleaned.length > 0) allowed_tools = cleaned;
  }

  const { token, hash, prefix } = generatePAT();

  const expires_at = expiresInDays
    ? new Date(Date.now() + expiresInDays * 86400000).toISOString()
    : null;

  const { data, error } = await supabase
    .from("api_tokens")
    .insert({
      user_id: user.id,
      name,
      description,
      agent_kind,
      token_hash: hash,
      token_prefix: prefix,
      scopes,
      allowed_tools,
      expires_at,
    })
    .select(
      "id, name, token_prefix, scopes, allowed_tools, agent_kind, description, expires_at, created_at"
    )
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ...data, token }, { status: 201 });
}
