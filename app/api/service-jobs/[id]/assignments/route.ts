import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data, error } = await supabase
    .from("service_assignments")
    .select("*, employees(id, name, position, phone, email)")
    .eq("service_job_id", id)
    .eq("user_id", user.id)
    .order("created_at");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ assignments: data ?? [] });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await req.json();
  const { employee_id, role, notes } = body;

  if (!employee_id) {
    return NextResponse.json({ error: "employee_id is required" }, { status: 400 });
  }

  const { data: existing } = await supabase
    .from("service_assignments")
    .select("id")
    .eq("service_job_id", id)
    .eq("employee_id", employee_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (existing) {
    return NextResponse.json({ error: "Employee already assigned to this job" }, { status: 409 });
  }

  const { data, error } = await supabase
    .from("service_assignments")
    .insert({
      user_id: user.id,
      service_job_id: id,
      employee_id,
      role: role || "technician",
      notes: notes || null,
    })
    .select("*, employees(id, name, position, phone, email)")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ assignment: data }, { status: 201 });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: _jobId } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await req.json();
  const { assignment_id } = body;

  if (!assignment_id) {
    return NextResponse.json({ error: "assignment_id is required" }, { status: 400 });
  }

  const { error } = await supabase
    .from("service_assignments")
    .delete()
    .eq("id", assignment_id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ success: true });
}
