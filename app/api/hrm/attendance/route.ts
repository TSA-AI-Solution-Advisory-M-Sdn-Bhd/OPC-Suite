import { NextRequest, NextResponse } from "next/server";
import { sanitizeHrmBody } from "@/lib/hrm/sanitize";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date");
  const employee_id = searchParams.get("employee_id");

  let query = supabase
    .from("attendance_records")
    .select("*, employees(id, name, employee_id)")
    .eq("user_id", user.id)
    .order("date", { ascending: false });

  if (date) query = query.eq("date", date);
  if (employee_id) query = query.eq("employee_id", employee_id);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const raw = await request.json();
  const body = sanitizeHrmBody(raw as Record<string, unknown>);

  const { data, error } = await supabase
    .from("attendance_records")
    .upsert(
      { ...body, user_id: user.id },
      { onConflict: "employee_id,date" }
    )
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
