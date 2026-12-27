import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireScope(req, "agent-tasks.write");
  if (denied) return denied;

  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const result = body.result && typeof body.result === "object" ? body.result : null;
  const agent_name =
    typeof body.agent_name === "string" && body.agent_name.trim()
      ? body.agent_name.trim()
      : null;

  const patch: Record<string, unknown> = {
    status: "done",
    completed_at: new Date().toISOString(),
  };
  if (result) patch.result = result;
  if (agent_name) patch.claimed_by_agent = agent_name;

  const { data, error } = await supabase
    .from("agent_tasks")
    .update(patch)
    .eq("id", id)
    .eq("user_id", user.id)
    .select("*")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(data);
}
