import { NextRequest, NextResponse } from "next/server";
import { sanitizeHrmBody } from "@/lib/hrm/sanitize";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const raw = await request.json();
  // Same "" → null coercion as POST. Specifically prevents the
  // department_id="" → uuid error when the user edits an employee
  // who has no department.
  const body = sanitizeHrmBody(raw as Record<string, unknown>);

  const { data, error } = await supabase
    .from("employees")
    .update({ ...body, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { error } = await supabase
    .from("employees")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
