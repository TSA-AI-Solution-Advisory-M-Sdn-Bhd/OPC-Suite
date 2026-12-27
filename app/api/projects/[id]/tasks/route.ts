import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");

  let query = supabase
    .from("project_tasks")
    .select("*, project_milestones(title), employees:assignee_employee_id(id, name), contacts:assignee_contact_id(id, name)")
    .eq("project_id", id)
    .eq("user_id", user.id)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });

  if (status) query = query.eq("status", status);

  const { data, error } = await query;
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
  const {
    title, description, milestone_id, priority, status, assignee_type,
    assignee_employee_id, assignee_contact_id, start_date, due_date,
    estimated_hours, parent_task_id, sort_order,
  } = body;

  if (!title) return NextResponse.json({ error: "title required" }, { status: 400 });

  const validStatuses = ["todo", "in_progress", "review", "done"];
  const taskStatus = validStatuses.includes(status) ? status : "todo";

  const { data, error } = await supabase
    .from("project_tasks")
    .insert({
      user_id: user.id,
      project_id: id,
      title,
      description: description || null,
      status: taskStatus,
      milestone_id: milestone_id || null,
      priority: priority || "medium",
      assignee_type: assignee_type || null,
      assignee_employee_id: assignee_employee_id || null,
      assignee_contact_id: assignee_contact_id || null,
      start_date: start_date || null,
      due_date: due_date || null,
      estimated_hours: estimated_hours || null,
      parent_task_id: parent_task_id || null,
      sort_order: sort_order ?? 0,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
