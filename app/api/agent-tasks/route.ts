/**
 * Agent task board — the "cowork" layer.
 *
 * Lets one AI agent (e.g. Claude) leave structured work for another AI agent
 * (e.g. Codex) within the same user's OPC workspace. Rows are RLS-scoped to
 * the authenticated user so the shared board is private per account.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

const VALID_STATUS = new Set(["open", "claimed", "done", "cancelled"]);
const VALID_PRIORITY = new Set(["low", "normal", "high", "urgent"]);

export async function GET(req: NextRequest) {
  const denied = await requireScope(req, "agent-tasks.read");
  if (denied) return denied;

  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const target_agent = searchParams.get("target_agent");
  const limit = Math.min(Number(searchParams.get("limit") ?? 50), 200);

  let q = supabase
    .from("agent_tasks")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (status && VALID_STATUS.has(status)) q = q.eq("status", status);
  if (target_agent) q = q.eq("target_agent", target_agent);

  const { data, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data: data ?? [] });
}

export async function POST(req: NextRequest) {
  const denied = await requireScope(req, "agent-tasks.write");
  if (denied) return denied;

  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await req.json().catch(() => ({}));
  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title) return NextResponse.json({ error: "title required" }, { status: 400 });

  const description = typeof body.description === "string" ? body.description : null;
  const target_agent =
    typeof body.target_agent === "string" ? body.target_agent : null;
  const created_by_agent =
    typeof body.created_by_agent === "string"
      ? body.created_by_agent
      : typeof body.agent_name === "string"
      ? body.agent_name
      : null;
  const priority =
    typeof body.priority === "string" && VALID_PRIORITY.has(body.priority)
      ? body.priority
      : "normal";
  const metadata =
    body.metadata && typeof body.metadata === "object" ? body.metadata : {};

  const { data, error } = await supabase
    .from("agent_tasks")
    .insert({
      user_id: user.id,
      title,
      description,
      target_agent,
      created_by_agent,
      priority,
      metadata,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
