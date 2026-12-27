import { NextRequest, NextResponse } from "next/server";
import { sanitizeHrmBody } from "@/lib/hrm/sanitize";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const department_id = searchParams.get("department_id");

  let query = supabase
    .from("employees")
    .select("*, departments!employees_department_id_fkey(id, name)")
    .eq("user_id", user.id)
    .order("name");

  if (status) query = query.eq("status", status);
  if (department_id) query = query.eq("department_id", department_id);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const raw = await request.json();
  // Coerce "" → null on uuid/date columns so an empty Department or
  // Join Date doesn't blow up Postgres with "invalid input syntax for
  // type uuid: ''".
  const body = sanitizeHrmBody(raw as Record<string, unknown>);

  // Auto-generate employee_id if not provided
  if (!body.employee_id) {
    const { count } = await supabase
      .from("employees")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id);
    body.employee_id = `EMP-${String((count ?? 0) + 1).padStart(3, "0")}`;
  }

  const { data, error } = await supabase
    .from("employees")
    .insert({ ...body, user_id: user.id })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
