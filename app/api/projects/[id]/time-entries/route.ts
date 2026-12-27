import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data, error } = await supabase
    .from("project_time_entries")
    .select("*, employees(id, name), project_tasks(id, title)")
    .eq("project_id", id)
    .eq("user_id", user.id)
    .order("entry_date", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { task_id, employee_id, entry_date, hours, description, billable } = body;

  if (!hours || hours <= 0) return NextResponse.json({ error: "hours required and must be > 0" }, { status: 400 });

  const { data, error } = await supabase
    .from("project_time_entries")
    .insert({
      user_id: user.id,
      project_id: id,
      task_id: task_id || null,
      employee_id: employee_id || null,
      entry_date: entry_date || new Date().toISOString().split("T")[0],
      hours,
      description: description || null,
      billable: billable ?? true,
    })
    .select("*, employees(id, name), project_tasks(id, title)")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const entryId = searchParams.get("entry_id");
  if (!entryId) return NextResponse.json({ error: "entry_id required" }, { status: 400 });

  const { error } = await supabase
    .from("project_time_entries")
    .delete()
    .eq("id", entryId)
    .eq("project_id", id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
