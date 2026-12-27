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
  const agent_name =
    typeof body.agent_name === "string" && body.agent_name.trim()
      ? body.agent_name.trim()
      : "unknown";

  // Atomic claim: only succeeds if still open.
  const { data, error } = await supabase
    .from("agent_tasks")
    .update({
      status: "claimed",
      claimed_by_agent: agent_name,
      claimed_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .eq("status", "open")
    .select("*")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) {
    return NextResponse.json(
      { error: "Task is not open or does not exist" },
      { status: 409 }
    );
  }
  return NextResponse.json(data);
}
