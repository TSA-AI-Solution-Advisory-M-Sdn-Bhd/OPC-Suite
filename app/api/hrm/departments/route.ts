import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET() {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data, error } = await supabase
    .from("departments")
    .select("id, name, head_employee_id, created_at, updated_at")
    .eq("user_id", user.id)
    .order("name");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();

  // Whitelist + sanitize. We only persist `name`. `head_employee_id` is
  // intentionally NOT accepted from clients in OPC (one-person company)
  // contexts — solo founders are the head of every department by default,
  // and the previous UI sent empty strings here which broke the UUID
  // column with `invalid input syntax for type uuid: ""`.
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) {
    return NextResponse.json({ error: "Department name is required" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("departments")
    .insert({ name, user_id: user.id })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
