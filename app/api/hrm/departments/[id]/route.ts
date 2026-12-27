import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Params) {
  const guard = await requireScope(request, "hrm.read");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data, error } = await supabase
    .from("departments")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Department not found" }, { status: 404 });
  return NextResponse.json(data);
}

export async function PATCH(request: NextRequest, { params }: Params) {
  const guard = await requireScope(request, "hrm.write");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();

  // Only `name` is writable, matching POST: `head_employee_id` is deliberately
  // not accepted from clients in a one-person-company context.
  const unknown = Object.keys(body).filter((k) => k !== "name");
  if (unknown.length > 0) {
    return NextResponse.json(
      { error: `Unknown or read-only fields: ${unknown.join(", ")}. Only 'name' can be changed.` },
      { status: 400 }
    );
  }

  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) {
    return NextResponse.json({ error: "Department name is required" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("departments")
    .update({ name, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .select()
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Department not found" }, { status: 404 });
  return NextResponse.json(data);
}

export async function DELETE(request: NextRequest, { params }: Params) {
  const guard = await requireScope(request, "hrm.write");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  // employees.department_id is ON DELETE SET NULL, so deleting a department
  // leaves its staff in place but unassigned. Say how many that affects rather
  // than silently detaching people.
  const { count } = await supabase
    .from("employees")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("department_id", id);

  const { data: existing } = await supabase
    .from("departments")
    .select("id")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!existing) return NextResponse.json({ error: "Department not found" }, { status: 404 });

  const { error } = await supabase
    .from("departments")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true, employees_unassigned: count ?? 0 });
}
