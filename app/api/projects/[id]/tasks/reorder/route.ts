import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { tasks } = body as { tasks: { id: string; status: string; sort_order: number }[] };

  if (!tasks || !Array.isArray(tasks)) {
    return NextResponse.json({ error: "tasks array required" }, { status: 400 });
  }

  const errors: string[] = [];
  for (const t of tasks) {
    const updates: Record<string, unknown> = { sort_order: t.sort_order, status: t.status };
    if (t.status === "done") updates.completed_at = new Date().toISOString();

    const { error } = await supabase
      .from("project_tasks")
      .update(updates)
      .eq("id", t.id)
      .eq("project_id", id)
      .eq("user_id", user.id);

    if (error) errors.push(error.message);
  }

  if (errors.length > 0) return NextResponse.json({ error: errors.join("; ") }, { status: 500 });
  return NextResponse.json({ ok: true });
}
