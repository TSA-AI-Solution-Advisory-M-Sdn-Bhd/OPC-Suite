/**
 * MCP tool-call usage log — powers the "Usage" tab in Developer settings.
 *
 * Returns the current user's recent tool calls (paginated) plus aggregated
 * counts so the UI can show "X calls in last 24h / 7d", success-rate, etc.
 */
import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export const runtime = "nodejs";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

export async function GET(req: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(req.url);
  const limit = Math.min(
    Number(searchParams.get("limit") ?? DEFAULT_LIMIT) || DEFAULT_LIMIT,
    MAX_LIMIT
  );
  const status = searchParams.get("status");
  const tokenId = searchParams.get("token_id");
  const sinceParam = searchParams.get("since");

  let q = supabase
    .from("mcp_tool_calls")
    .select("id, token_id, agent_kind, tool_name, status, error_message, duration_ms, arguments, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (status && ["ok", "denied", "error"].includes(status)) q = q.eq("status", status);
  if (tokenId) q = q.eq("token_id", tokenId);
  if (sinceParam) q = q.gte("created_at", sinceParam);

  const { data, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Aggregate over the last 7 days for the summary cards
  const sevenDaysAgo = new Date(Date.now() - 7 * 86400000).toISOString();
  const { data: window7d } = await supabase
    .from("mcp_tool_calls")
    .select("status, tool_name, agent_kind, duration_ms, created_at")
    .eq("user_id", user.id)
    .gte("created_at", sevenDaysAgo);

  const window = window7d ?? [];
  const oneDayAgo = Date.now() - 86400000;

  const summary = {
    total_7d: window.length,
    total_24h: window.filter((r) => new Date(r.created_at).getTime() >= oneDayAgo).length,
    ok_7d: window.filter((r) => r.status === "ok").length,
    error_7d: window.filter((r) => r.status === "error").length,
    denied_7d: window.filter((r) => r.status === "denied").length,
    avg_duration_ms:
      window.length > 0
        ? Math.round(
            window.reduce((s, r) => s + (r.duration_ms ?? 0), 0) / window.length
          )
        : 0,
    top_tools: countBy(window.map((r) => r.tool_name)),
    by_agent: countBy(window.map((r) => r.agent_kind ?? "unknown")),
  };

  return NextResponse.json({
    data: data ?? [],
    summary,
  });
}

function countBy(values: string[]): { name: string; count: number }[] {
  const map = new Map<string, number>();
  for (const v of values) map.set(v, (map.get(v) ?? 0) + 1);
  return [...map.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);
}
