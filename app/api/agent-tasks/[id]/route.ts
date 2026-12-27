import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

const VALID_STATUS = new Set(["open", "claimed", "done", "cancelled"]);

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireScope(req, "agent-tasks.read");
  if (denied) return denied;

  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const { data, error } = await supabase
    .from("agent_tasks")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(data);
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireScope(req, "agent-tasks.write");
  if (denied) return denied;

  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  const patch: Record<string, unknown> = {};
  if (typeof body.title === "string") patch.title = body.title;
  if (typeof body.description === "string") patch.description = body.description;
  if (typeof body.priority === "string") patch.priority = body.priority;
  if (typeof body.status === "string" && VALID_STATUS.has(body.status)) {
    patch.status = body.status;
    if (body.status === "done") patch.completed_at = new Date().toISOString();
  }
  if (body.metadata && typeof body.metadata === "object") patch.metadata = body.metadata;

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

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

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireScope(req, "agent-tasks.write");
  if (denied) return denied;

  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const { error } = await supabase
    .from("agent_tasks")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
